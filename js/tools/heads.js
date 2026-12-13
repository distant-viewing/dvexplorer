// Head detection draws boxes and fills in a table just as object detection
// does; only the model, and the engine that runs it, differ (see js/tools.js).
import { detectionTool } from './object.js';

export default detectionTool({ threshold: 0.25, nothing: 'No heads detected.' });
