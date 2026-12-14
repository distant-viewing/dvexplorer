// Runs the measurements of js/app/phonetics.js away from the page, so that
// the page and its video stay responsive. It is sent { samples, rate } and
// replies with { type: 'progress', fraction } as it goes, then
// { type: 'done', result } or { type: 'error', message }.

import { measure } from './phonetics.js';

onmessage = ({ data: { samples, rate } }) => {
  try {
    const result = measure(samples, rate, (fraction) => postMessage({ type: 'progress', fraction }));
    postMessage({ type: 'done', result }, Object.values(result).map((column) => column.buffer));
  } catch (error) {
    postMessage({ type: 'error', message: error?.message ?? String(error) });
  }
};
