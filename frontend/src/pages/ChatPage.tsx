import { ChatArea } from '../components/Chat/ChatArea';
import { OrionStage } from '../components/Chat/OrionStage';
import { SystemPanel } from '../components/Chat/SystemPanel';
import { useAppStore } from '../lib/store';

export function ChatPage() {
  const systemPanelOpen = useAppStore((s) => s.systemPanelOpen);

  return (
    <div className="flex h-full overflow-hidden">
      <div className="orion-deck">
        <OrionStage />
        <div className="orion-chat">
          <ChatArea />
        </div>
      </div>
      {systemPanelOpen && <SystemPanel />}
    </div>
  );
}
