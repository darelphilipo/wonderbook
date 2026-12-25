#!/usr/bin/env node
/**
 * T-FETCH1a: download the next picture files before the content run starts.
 *
 * The workflow runs this before the 22 minute clock when the file exists.
 * It reads TASKS.md; if the next task (In Progress first, then the top of the
 * Queue) is not a T-CU2 task it exits at once. Otherwise it takes the next 5
 * topics of that pack with no story yet and saves the 8 best saved photo
 * choices of each through the picker's own download function into the same
 * .content-cache/ place the picker looks in. It stops itself after 4 minutes,
 * keeps what it has, and always exits 0.
 *
 * Usage:
 *   node scripts/prefetch-content.mjs [--root <dir>]
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { downloadImage, savedExtraChoices } from './pick-starter-photos.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MAX_TOPICS = 5;
const PHOTOS_PER_TOPIC = 8;
const TIME_LIMIT_MS = 4 * 60 * 1000;
const PACKS = {
  a: 'human-body-brain',
  b: 'earth-wild-weather',
  c: 'mega-machines',
  d: 'world-wonders-countries',
};

function readJson(filePath) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
}

/** The pack named by a T-CU2 task id, or null for any other task. */
export function packForTask(taskId) {
  const match = /^T-CU2([a-d])(?:-|$)/i.exec(String(taskId || ''));
  return match ? PACKS[match[1].toLowerCase()] : null;
}

/** In Progress first, then the top of the Queue. */
export function findNextTask(tasksText) {
  const lines = String(tasksText || '').split(/\r?\n/);
  const firstTaskIn = (heading) => {
    let current = null;
    for (const line of lines) {
      const headingMatch = /^##\s+(.+?)\s*$/.exec(line);
      if (headingMatch) {
        current = headingMatch[1].trim().toLowerCase();
        continue;
      }
      if (current !== heading) continue;
      const taskMatch = /^\s*-\s*\[\s*\]\s*\*\*([A-Za-z0-9-]+)/.exec(line);
      if (taskMatch) return taskMatch[1];
    }
    return null;
  };
  return firstTaskIn('in progress') || firstTaskIn('queue');
}

/** Every story id already saved in the manifest or any pack articles file. */
function existingStoryIds(root) {
  const ids = new Set();
  const manifest = readJson(path.join(root, 'content', 'manifest.json'));
  for (const article of manifest?.starter_articles ?? []) {
    if (article?.id) ids.add(article.id);
  }
  const packsDir = path.join(root, 'public', 'packs');
  let packNames = [];
  try {
    packNames = fs.readdirSync(packsDir);
  } catch {
    packNames = [];
  }
  for (const name of packNames) {
    const pack = readJson(path.join(packsDir, name, 'articles.json'));
    for (const article of pack?.articles ?? []) {
      if (article?.id) ids.add(article.id);
    }
  }
  return ids;
}

function safeMessage(error) {
  const message = String(error?.message || error || '');
  if (/429|too many requests/i.test(message)) return 'Wikimedia asked us to wait';
  return message;
}

export async function prefetchContent({
  root = ROOT,
  tasksText = null,
  maxTopics = MAX_TOPICS,
  photosPerTopic = PHOTOS_PER_TOPIC,
  timeLimitMs = TIME_LIMIT_MS,
  now = Date.now,
  log = console.log,
  warn = console.warn,
} = {}) {
  const summary = {
    task: null,
    pack: null,
    topics: [],
    downloaded: 0,
    failed: 0,
    stopped: false,
  };
  let rawTasks = tasksText;
  if (rawTasks === null) {
    try {
      rawTasks = fs.readFileSync(path.join(root, 'TASKS.md'), 'utf8');
    } catch {
      return summary;
    }
  }
  const task = findNextTask(rawTasks);
  summary.task = task;
  const pack = packForTask(task);
  if (!pack) return summary;
  summary.pack = pack;

  const topicsData = readJson(
    path.join(root, 'content', 'expansion-topics.json'),
  );
  const topics = Array.isArray(topicsData?.topics) ? topicsData.topics : [];
  const stories = existingStoryIds(root);
  const chosen = topics
    .filter((topic) => topic?.pack === pack && !stories.has(topic.id))
    .slice(0, maxTopics);
  summary.topics = chosen.map((topic) => topic.id);

  const deadline = now() + timeLimitMs;
  const controller = new AbortController();
  const timer =
    timeLimitMs > 0
      ? setTimeout(() => controller.abort(), timeLimitMs)
      : null;
  if (timer?.unref) timer.unref();
  const timeLeft = () => now() < deadline && !controller.signal.aborted;

  try {
    for (const topic of chosen) {
      if (!timeLeft()) {
        summary.stopped = true;
        break;
      }
      let choices = [];
      try {
        choices = savedExtraChoices(topic, {
          root,
          canUse: (candidate) => candidate?.outcome === 'pass',
        }).slice(0, photosPerTopic);
      } catch (error) {
        summary.failed += 1;
        warn(`Photo list for ${topic.id} could not be read: ${safeMessage(error)}`);
        continue;
      }
      for (const candidate of choices) {
        if (!timeLeft()) {
          summary.stopped = true;
          break;
        }
        try {
          await downloadImage(candidate, topic, {
            root,
            signal: controller.signal,
          });
          summary.downloaded += 1;
        } catch (error) {
          summary.failed += 1;
          warn(`Photo for ${topic.id} was not saved: ${safeMessage(error)}`);
          if (controller.signal.aborted) {
            summary.stopped = true;
            break;
          }
        }
      }
      if (summary.stopped) break;
    }
  } finally {
    if (timer) clearTimeout(timer);
  }

  if (summary.topics.length > 0) {
    const note = summary.stopped ? ' Stopped at the time limit.' : '';
    log(
      `Early photos: ${summary.downloaded} saved for ${summary.topics.length} topics (${summary.topics.join(', ')}).${note}`,
    );
  }
  return summary;
}

const rootIndex = process.argv.indexOf('--root');
const cwdHasTasks = fs.existsSync(path.join(process.cwd(), 'TASKS.md'));
const cliRoot =
  rootIndex >= 0 && process.argv[rootIndex + 1]
    ? path.resolve(process.argv[rootIndex + 1])
    : process.env.WONDERBOOK_ROOT
      ? path.resolve(process.env.WONDERBOOK_ROOT)
      : cwdHasTasks
        ? process.cwd()
        : ROOT;

const isDirectRun =
  typeof process.argv[1] === 'string' &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  prefetchContent({ root: cliRoot })
    .catch((error) => {
      console.warn(`Early photo download stopped: ${safeMessage(error)}`);
    })
    .finally(() => {
      process.exitCode = 0;
    });
}
