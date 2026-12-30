import { HeaderChoice, TablerIcon } from '@ein/ui/components';
import { type FoundScope, useFoundScope } from '../lib/found-scope.ts';

/** What the Devices page's Found tab shows, chosen in the page's header (the panel's `choices`). */
export default function FoundDevicesChoices() {
  const [scope, setScope] = useFoundScope();
  return (
    <HeaderChoice
      label='Show'
      value={scope}
      onChange={(next) => setScope(next as FoundScope)}
      options={[
        { value: 'addable', label: 'Can be added', icon: <TablerIcon name='plus' size={18} /> },
        { value: 'new', label: 'Not a device yet', icon: <TablerIcon name='radar' size={18} /> },
        { value: 'all', label: 'Everything', icon: <TablerIcon name='list' size={18} /> },
      ]}
    />
  );
}
