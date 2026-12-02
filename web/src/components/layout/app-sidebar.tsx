import { Tooltip } from "antd";
import { Bot } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";

import { navigationTools, type NavigationToolSlug } from "@/constant/navigation-tools";
import { cn } from "@/lib/utils";
import { useAgentStore } from "@/stores/use-agent-store";

const toolItems = navigationTools.filter((tool) => tool.slug !== "config");
const configItem = navigationTools.find((tool) => tool.slug === "config")!;

/** 桌面版的左侧图标导航；网页版仍用顶部横排导航。 */
export function AppSidebar() {
    const { t } = useTranslation();
    const { pathname } = useLocation();
    const togglePanel = useAgentStore((state) => state.togglePanel);
    const panelOpen = useAgentStore((state) => state.panelOpen);
    const slug = pathname.split("/").filter(Boolean)[0];
    const activeToolSlug = navigationTools.some((tool) => tool.slug === slug) ? (slug as NavigationToolSlug) : undefined;

    const renderItem = (tool: (typeof navigationTools)[number]) => {
        const Icon = tool.icon;
        const active = tool.slug === activeToolSlug;
        return (
            <Tooltip key={tool.slug} title={t(`navigation.${tool.slug}`)} placement="right" mouseEnterDelay={0.3}>
                <Link to={`/${tool.slug}`} aria-label={t(`navigation.${tool.slug}`)} className={cn("grid size-9 place-items-center rounded-lg transition", active ? "bg-black/[0.07] dark:bg-white/10" : "hover:bg-black/5 dark:hover:bg-white/[0.07]")}>
                    <Icon className={cn("size-[18px]", active ? "opacity-100" : "opacity-60")} />
                </Link>
            </Tooltip>
        );
    };

    return (
        <aside className="flex shrink-0 flex-col items-center gap-1 border-r border-stone-200/70 py-2.5 dark:border-stone-800/70" style={{ width: 52 }}>
            <Link to="/canvas" aria-label={t("meta.title")} className="mb-1.5 grid size-9 place-items-center text-stone-950 dark:text-stone-100">
                <span className="size-[18px] bg-current" style={{ mask: "url(/logo.svg) center / contain no-repeat", WebkitMask: "url(/logo.svg) center / contain no-repeat" }} />
            </Link>
            {toolItems.map(renderItem)}
            <div className="flex-1" />
            <Tooltip title={t(panelOpen ? "topNav.closeAgent" : "topNav.openAgent")} placement="right" mouseEnterDelay={0.3}>
                <button type="button" onClick={togglePanel} aria-label={t(panelOpen ? "topNav.closeAgent" : "topNav.openAgent")} className={cn("grid size-9 place-items-center rounded-lg transition", panelOpen ? "bg-black/[0.07] dark:bg-white/10" : "hover:bg-black/5 dark:hover:bg-white/[0.07]")}>
                    <Bot className={cn("size-[18px]", panelOpen ? "opacity-100" : "opacity-60")} />
                </button>
            </Tooltip>
            {renderItem(configItem)}
        </aside>
    );
}
