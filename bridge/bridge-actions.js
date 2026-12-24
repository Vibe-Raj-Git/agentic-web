import {reads} from '../js/public-actions.js';

// Only the controlled local server has a caller. Production has no approved peers.
export function registerActions(actions) {
  const callerOrigins = globalThis.location?.origin==='http://localhost:8080'
    ? ['http://127.0.0.1:8081'] : [];
  const catalogue = reads.find(read => read.name === 'search_places');
  actions.register({...catalogue,availability:'bridge',callerOrigins});
}
