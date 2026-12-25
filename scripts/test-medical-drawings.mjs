#!/usr/bin/env node
/** Tests that medical drawings are allowed only in My Body, as a hand-picked extra. */
import assert from 'node:assert/strict';
import { detectPhotoKind, medicalDrawing } from './photo-kind.mjs';
import { inspectRejectReason } from './pick-starter-photos.mjs';
import { checkMedicalDrawing } from './validate-content.mjs';

const body = { id: 'hiccups', category: 'body' };
const animal = { id: 'blue-whale', category: 'animals' };
const file = (fileTitle, author = 'Ann', description = '') => ({
  fileTitle: `File:${fileTitle}`,
  author,
  description,
  categories: [],
  mime: 'image/png',
});
const picked = { extra: true, drawing: true };
const diaphragm = file('3D Medical Animation Diaphragm Structure.jpg', 'https://www.scientificanimations.com');
const cell = file('Blausen 0676 Neutrophil.png', 'BruceBlaus');
const lynch = file('Lungs front.jpg', 'Patrick J. Lynch, medical illustrator', 'Medical illustration of lungs');

for (const drawing of [diaphragm, cell, lynch]) {
  assert.equal(inspectRejectReason(drawing, body, picked), null, drawing.fileTitle);
  assert.match(inspectRejectReason(drawing, animal, picked), /only for My Body/);
  assert.match(inspectRejectReason(drawing, body, { extra: true }), /by hand/);
  assert.match(inspectRejectReason(drawing, body, { drawing: true }), /by hand/);
}
const pack = { id: 'x', pack: 'human-body-brain' };
assert.equal(inspectRejectReason(cell, pack, picked), null);

// Textbook figures, old drawings, AI pictures and scary ones stay out, even in My Body.
assert.match(inspectRejectReason(file('1113 The Diaphragm.jpg', 'OpenStax'), body, picked), /labels/);
for (const bad of [
  file('Old drawing of a heart.jpg'),
  file('Blausen wound drawing.png', 'BruceBlaus'),
  file('Blausen heart diagram.png', 'BruceBlaus'),
  file('Blausen AI-generated heart.png', 'BruceBlaus'),
]) {
  assert.ok(inspectRejectReason(bad, body, picked), bad.fileTitle);
}
assert.equal(inspectRejectReason(file('Glass of water.jpg'), body, {}), null);

assert.equal(detectPhotoKind('Blausen 0676 Neutrophil.png'), 'drawing');
assert.equal(medicalDrawing('A blue whale by Ann'), null);

const credit = { title: 'Blausen 0676 Neutrophil.png', author: 'BruceBlaus', shot: 'drawing' };
const words = { alt: 'A drawing of a white blood cell', caption: 'Drawing: a germ fighter' };
assert.deepEqual(checkMedicalDrawing(credit, { body: true, ...words }), []);
assert.equal(checkMedicalDrawing(credit, { body: false, ...words }).length, 1);
assert.equal(checkMedicalDrawing(credit, { body: true, main: true }).length, 1);
assert.equal(checkMedicalDrawing({ ...credit, shot: 'object' }, { body: true, ...words }).length, 1);
assert.equal(checkMedicalDrawing(credit, { body: true, alt: 'A white blood cell', caption: 'A cell' }).length, 2);
assert.equal(checkMedicalDrawing({ title: '2306 The Larynx.jpg', author: 'OpenStax College' }, { body: true, ...words }).length, 1);
assert.deepEqual(checkMedicalDrawing({ title: 'Whale.jpg', author: 'Ann', shot: 'alive' }, { body: false }), []);
console.log('Medical drawing tests passed.');
