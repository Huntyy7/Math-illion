/**
 * The same questions, schedule and points the game uses, bundled into the server.
 * Cloudflare redeploys when `main` changes, so the nightly schedule reaches here too.
 */

import config from '../data/config.json' with { type: 'json' };
import days from '../data/days.json' with { type: 'json' };
import categoryRecall from '../data/category_recall.json' with { type: 'json' };
import numberGen from '../data/number_gen.json' with { type: 'json' };
import letterConstraint from '../data/letter_constraint.json' with { type: 'json' };
import counterexample from '../data/counterexample.json' with { type: 'json' };
import gridHunt from '../data/grid_hunt.json' with { type: 'json' };
import visualGridHunt from '../data/visual_grid_hunt.json' with { type: 'json' };
import cleanSweep from '../data/clean_sweep.json' with { type: 'json' };
import checklist from '../data/checklist.json' with { type: 'json' };
import fillGaps from '../data/fill_gaps.json' with { type: 'json' };
import venn from '../data/venn.json' with { type: 'json' };
import dynamicEval from '../data/dynamic_eval.json' with { type: 'json' };
import letterRack from '../data/letter_rack.json' with { type: 'json' };
import numberRack from '../data/number_rack.json' with { type: 'json' };

export { config, days };

export const questions = [
  ...categoryRecall,
  ...numberGen,
  ...letterConstraint,
  ...counterexample,
  ...gridHunt,
  ...visualGridHunt,
  ...cleanSweep,
  ...fillGaps,
  ...checklist,
  ...venn,
  ...dynamicEval,
  ...letterRack,
  ...numberRack
];

export const questionMap = new Map(questions.map((question) => [question.id, question]));
