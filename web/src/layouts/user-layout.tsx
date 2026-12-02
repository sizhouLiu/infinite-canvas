import type { ReactNode } from "react";

import { AgentPanel } from "@/components/agent/agent-panel";
import { AppChrome } from "@/components/layout/app-chrome";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { AppTopNav } from "@/components/layout/app-top-nav";
import { IS_DESKTOP } from "@/constant/runtime-config";

export default function UserLayout({ children }: { children: ReactNode }) {
    return (
        <div className="flex h-dvh overflow-hidden bg-background text-foreground">
            {/* 桌面版用左侧图标导航，横向空间全部留给工作区；画布页也保留，不再整条隐藏导航 */}
            {IS_DESKTOP ? <AppSidebar /> : null}
            <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
                {IS_DESKTOP ? null : <AppTopNav />}
                <div className="min-h-0 flex-1 overflow-hidden">{children}</div>
            </div>
            <AgentPanel />
            <AppChrome />
        </div>
    );
}
