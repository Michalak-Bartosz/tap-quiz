// Jedyne miejsce importu zod. `jitless` wyłącza kompilację walidatorów przez `new Function`,
// której próbę zod sprawdza przy pierwszym schemacie. Nasz CSP nie dopuszcza `unsafe-eval`,
// więc bez tego konsola przeglądarki zgłasza naruszenie script-src (a zod i tak przechodzi na wolniejszą ścieżkę).
import { z } from 'zod';

z.config({ jitless: true });

export { z };
