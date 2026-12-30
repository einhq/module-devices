import { usePersistedState } from '@ein/ui/hooks';

/** Which of what was found is shown: what can be added, what is no device yet, or everything. */
export type FoundScope = 'addable' | 'new' | 'all';

/** The Found tab's choice, which its list and the header's control share. */
export const useFoundScope = () => usePersistedState<FoundScope>('found-devices.scope', 'addable');
