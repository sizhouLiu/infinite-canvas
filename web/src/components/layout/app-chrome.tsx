import { useEffect, useRef } from "react";

import { AppConfigModal } from "@/components/layout/app-config-modal";
import { useAgentStore } from "@/stores/use-agent-store";

/** 与导航样式无关的全局挂载点：配置弹窗和已保存 token 的 Agent 自动连接。 */
export function AppChrome() {
    const autoConnectRef = useRef(false);
    const agentToken = useAgentStore((state) => state.token);
    const agentEnabled = useAgentStore((state) => state.enabled);
    const agentConnected = useAgentStore((state) => state.connected);
    const connectAgent = useAgentStore((state) => state.connectAgent);

    useEffect(() => {
        if (autoConnectRef.current || agentEnabled || agentConnected || !agentToken.trim()) return;
        autoConnectRef.current = true;
        connectAgent({ silent: true });
    }, [agentConnected, agentEnabled, agentToken, connectAgent]);

    return <AppConfigModal />;
}
