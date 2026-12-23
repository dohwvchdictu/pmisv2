import type { Icon as TablerIcon, IconProps } from '@tabler/icons-react';
import {
    IconArchive as Archive,
    IconArrowBarToDown as ArrowDownToLine,
    IconRosetteDiscountCheck as BadgeCheck,
    IconBuilding as Building2,
    IconClipboard as Clipboard,
    IconClipboardList as ClipboardList,
    IconCoins as Coins,
    IconFileTime as FileClock,
    IconFolderOpen as FolderOpen,
    IconFolders as FolderTree,
    IconInbox as Inbox,
    IconKey as KeyRound,
    IconBuildingBank as Landmark,
    IconStack2 as Layers,
    IconLock as Lock,
    IconStack2 as Layers3,
    IconMap as MapIcon,
    IconListCheck as ListChecks,
    IconMapPin as MapPin,
    IconMessageDots as MessageSquareText,
    IconNetwork as Network,
    IconPackage as Package,
    IconShieldCheck as ShieldCheck,
    IconSquare as Square,
    IconBuildingStore as Store,
    IconTags as Tags,
    IconTruck as Truck,
    IconUser as UserRound,
    IconUsers as Users,
    IconWallet as Wallet,
} from '@tabler/icons-react';

/**
 * Filament heroicon names used by PMIS v1's admin resources, mapped to the
 * closest Tabler icon. Unknown names fall back to a neutral square.
 */
const ICONS: Record<string, TablerIcon> = {
    'heroicon-o-building-office': Building2,
    'heroicon-o-building-office-2': Building2,
    'heroicon-o-building-library': Landmark,
    'heroicon-o-inbox-stack': Inbox,
    'heroicon-o-tag': Tags,
    'heroicon-o-rectangle-stack': Layers,
    'heroicon-o-user-group': Users,
    'heroicon-o-users': Users,
    'heroicon-o-user': UserRound,
    'heroicon-o-user-circle': UserRound,
    'heroicon-o-banknotes': Coins,
    'heroicon-o-currency-dollar': Coins,
    'heroicon-o-wallet': Wallet,
    'heroicon-o-folder': FolderTree,
    'heroicon-o-queue-list': ListChecks,
    'heroicon-o-list-bullet': ListChecks,
    'heroicon-o-clipboard-document-list': ClipboardList,
    'heroicon-o-map-pin': MapPin,
    'heroicon-o-map': MapIcon,
    'heroicon-o-clipboard-document': Clipboard,
    'heroicon-o-inbox-arrow-down': ArrowDownToLine,
    'heroicon-o-square-3-stack-3d': Layers3,
    'heroicon-o-folder-open': FolderOpen,
    'heroicon-o-chat-bubble-left-ellipsis': MessageSquareText,
    'heroicon-o-chat-bubble-bottom-center-text': MessageSquareText,
    'heroicon-o-truck': Truck,
    'heroicon-o-building-storefront': Store,
    'heroicon-o-check-badge': BadgeCheck,
    'heroicon-o-archive-box': Archive,
    'heroicon-o-cube': Package,
    'heroicon-o-shield-check': ShieldCheck,
    'heroicon-o-key': KeyRound,
    'heroicon-o-lock-closed': Lock,
    'heroicon-o-document-magnifying-glass': FileClock,
    'heroicon-o-clock': FileClock,
    'heroicon-o-share': Network,
};

export function AdminIcon({ name, ...props }: { name: string } & IconProps) {
    const Icon = ICONS[name] ?? Square;

    return <Icon aria-hidden="true" {...props} />;
}
