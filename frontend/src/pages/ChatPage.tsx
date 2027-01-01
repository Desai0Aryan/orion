import { ChatArea } from '../components/Chat/ChatArea';
import { SystemPanel } from '../components/Chat/SystemPanel';
import { BrainHologram } from '../components/Chat/BrainHologram';
import { useAppStore } from '../lib/store';

export function ChatPage() {
  const systemPanelOpen = useAppStore((s) => s.systemPanelOpen);

  return (
    <div className="flex h-full overflow-hidden">
      <div className="flex-1 min-w-0 flex flex-col">
        <BrainHologram />
        <div className="flex-1 min-h-0">
          <ChatArea />
        </div>
      </div>
      {systemPanelOpen && <SystemPanel />}
    </div>
  );
}
