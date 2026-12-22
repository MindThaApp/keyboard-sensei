import { buildGuitarCourse, buildViolinCourse } from "./courses.js";

const guitar = buildGuitarCourse();
const violin = buildViolinCourse();
/** Both courses together (used by this package's own tests and by hosts that serve every course). */
export const lessons = [...guitar.lessons, ...violin.lessons];
export const exercises = [...guitar.exercises, ...violin.exercises];
