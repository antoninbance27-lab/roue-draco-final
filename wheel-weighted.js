/**
 * Roue pondérée — réutilise la logique COMMU (son + animation) avec index pré-déterminé.
 */
import { dessinerRoue, tournerLaRoueAvecIndex } from './roue.js';

export function tournerLaRouePonderee(films, idCanvas, indexGagnant, onGagnant) {
    tournerLaRoueAvecIndex(films, idCanvas, indexGagnant, onGagnant);
}

export { dessinerRoue };
