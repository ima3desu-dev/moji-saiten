import { createRequire } from 'node:module';
import { setCvImporter } from '../src/reader/cv';

const require = createRequire(import.meta.url);
setCvImporter(async () => ({ cv: require('@techstark/opencv-js') }));
