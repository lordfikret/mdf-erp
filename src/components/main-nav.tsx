
"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useStore } from "@/lib/store";
import { isPagePathDisabled, PROTECTED_PAGE_HREFS, useDisabledPages } from "@/lib/page-access";
import {
  LayoutDashboard,
  Cog,
  Settings,
  ClipboardList,
  Wrench,
  ClipboardPlus,
  Megaphone,
  Truck,
  Hammer,
  UserCog,
  FileSpreadsheet,
  Package as PackageIcon,
  Factory,
  CheckSquare,
  ChevronDown,
  ShieldX,
  ShieldCheck,
  PersonStanding,
  FlaskConical,
  Dot,
  ClipboardCheck,
  BarChart3,
  Wand2,
  Mail,
  Zap,
  ListPlus,
  TestTube,
  Package,
  Calendar,
  MessageSquareWarning,
  Bug,
  Bot,
  ScanLine,
  History,
  Search,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { SidebarMenu, SidebarMenuItem, SidebarMenuButton, SidebarSeparator, SidebarMenuSub, SidebarMenuSubItem, SidebarMenuSubButton, useSidebar } from "@/components/ui/sidebar";
import { Badge } from "@/components/ui/badge";
import { type Permission } from "@/lib/permissions";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";

type NavLink = {
  name: string;
  href: string;
  icon: React.ElementType;
  permission: Permission;
  badge?: 'announcements' | 'cupShipmentCounts' | 'taskCounts';
  subItems?: (Omit<NavLink, 'subItems' | 'badge' | 'permission'> & { permission?: Permission })[];
};

const mainFactoryLinks: NavLink[] = [
  { name: 'Silahlık', href: '/silahlik', icon: ShieldCheck, permission: 'view_armory' },
  {
    name: "Gösterge Paneli",
    href: "/dashboard",
    icon: LayoutDashboard,
    permission: 'view_dashboard',
  },
  {
    name: "Görevlerim",
    href: "/tasks",
    icon: ClipboardCheck,
    permission: 'view_tasks',
    badge: 'taskCounts',
    subItems: [
        { name: "Pano Görünümü", href: "/tasks", icon: Dot },
        { name: "Takvimim", href: "/tasks/calendar", icon: Calendar },
    ]
  },
  {
    name: "Mesai",
    href: "/mesailer",
    icon: Calendar,
    permission: 'view_overtime',
    subItems: [
        { name: "Mesai Talepleri", href: "/mesailer", icon: Dot, permission: 'view_overtime' },
        { name: "Mesailerim", href: "/mesailerim", icon: Dot, permission: 'view_own_overtime' },
        { name: "Mesai E-posta Ayarları", href: "/mesailer/eposta-ayarlari", icon: Dot, permission: 'manage_overtime_email' },
    ],
  },
  {
    name: "Yoklama",
    href: "/yoklama",
    icon: ClipboardCheck,
    permission: 'view_attendance',
  },
  {
    name: "Operatör Ekranı",
    href: "/operator-view",
    icon: PersonStanding,
    permission: 'view_operator_screen',
  },
  {
    name: "Fabrika Görünümü",
    href: "/factory-view",
    icon: Factory,
    permission: 'view_factory_view',
    subItems: [
        { name: "Genel Görünüm", href: "/factory-view", icon: Dot },
        { name: "Fişek Fabrikası", href: "/fisek-fabrikasi", icon: Dot },
    ]
  },
  {
    name: "Makineler",
    href: "/machines",
    icon: Cog,
    permission: 'view_machines',
  },
  {
    name: "İş Emirleri",
    href: "/work-orders",
    icon: ClipboardList,
    permission: 'view_work_orders',
  },
  {
    name: "Müşteri Şikayetleri",
    href: "/musteri-sikayetleri",
    icon: MessageSquareWarning,
    permission: 'view_customer_complaints',
  },
  {
    name: "Üretim Girişi",
    href: "/uretim-girisi",
    icon: ClipboardPlus,
    permission: 'enter_direct_production',
  },
  {
    name: "Dolum Hattı Verileri",
    href: "/dolum-hatti-verileri",
    icon: FileSpreadsheet,
    permission: 'view_filling_line_records',
  },
  {
    name: "Üretim Kontrol Formları",
    href: "/uretim-kontrol-formlari/e-tablo",
    icon: ClipboardList,
    permission: 'view_quality_control',
    subItems: [
        { name: "E-Tablo Formlar", href: "/uretim-kontrol-formlari/e-tablo", icon: Dot, permission: 'view_quality_control' },
        { name: "Dijital Form Girişi", href: "/uretim-kontrol-formlari/giris", icon: Dot, permission: 'create_qc_storage_forms' },
        { name: "Dijital Form Tanımlama", href: "/uretim-kontrol-formlari/tanimlama", icon: Dot, permission: 'qc_define_template' },
    ]
  },
  {
    name: "Kalite Kontrol Formları",
    href: "/kalite-kontrol-formlari/giris",
    icon: ClipboardCheck,
    permission: 'view_qc_records',
    subItems: [
        { name: "Kalite Veri Girişi", href: "/kalite-kontrol-formlari/giris", icon: Dot, permission: 'add_qc_record' },
        { name: "Kalite Form Kayıtları", href: "/kalite-kontrol-formlari/kayitlar", icon: Dot, permission: 'view_qc_records' },
        { name: "Kalite Raporları", href: "/kalite-kontrol-formlari/raporlar", icon: Dot, permission: 'view_qc_reports' },
        { name: "İstatistikler", href: "/kalite-kontrol-formlari/istatistikler", icon: Dot, permission: 'view_qc_statistics' },
        { name: "Şablon Tanımlama", href: "/kalite-kontrol-formlari/tanimlama", icon: Dot, permission: 'qc_define_template' },
    ]
  },
  {
    name: "Kalite Kontrol",
    href: "/kalite-kontrol/kalite-verileri",
    icon: ClipboardCheck,
    permission: 'view_quality_data',
     subItems: [
        { name: "Kalite Verileri", href: "/kalite-kontrol/kalite-verileri", icon: Dot, permission: 'view_quality_data' },
        { name: "Kalite Haftalık Rapor", href: "/kalite-kontrol/haftalik-rapor", icon: BarChart3, permission: 'view_quality_weekly_report' },
        { name: "GKK Takip", href: "/kalite-kontrol/gkk-takip", icon: Dot, permission: 'view_gkk_tracking' },
        { name: "GKK Raporları", href: "/kalite-kontrol/gkk-raporlari", icon: FileSpreadsheet, permission: 'view_gkk_reports' },
        { name: "GKK Tanımlamaları", href: "/kalite-kontrol/gkk-tanimlamalari", icon: ListPlus, permission: 'manage_gkk_definitions' },
    ]
  },
  {
    name: "Kalıp/Zımba Takip",
    href: "/kalip-zimba-takip",
    icon: CheckSquare,
    permission: 'view_mold_logs',
    subItems: [
        { name: "Örs Kalıp/Zımba Takip", href: "/kalip-zimba-takip/ors", icon: Dot },
        { name: "Cup Kalıp/Zımba Takip", href: "/kalip-zimba-takip/cup", icon: Dot },
        { name: "Leadcore Kalıp/Zımba Takip", href: "/kalip-zimba-takip/leadcore", icon: Dot },
        { name: "FMJ Pres Kalıp/Zımba Takip", href: "/kalip-zimba-takip/fmj-pres", icon: Dot },
        { name: "Kovan Pres Kalıp/Zımba Takip", href: "/kalip-zimba-takip/kovan-pres", icon: Dot },
        { name: "Tırnak Açma Kalıp/Zımba Takip", href: "/kalip-zimba-takip/tirnak-acma", icon: Dot },
        { name: "Parça Tanımlama", href: "/kalip-zimba-takip/parca-tanimlama", icon: Dot },
        { name: "Kalıp Zımba Ömürleri", href: "/kalip-zimba-takip/kalip-zimba-omurleri", icon: Dot },
    ]
  },
  {
    name: "Cup-Örs Sevkiyat",
    href: "/cup-ors-sevkiyat",
    icon: Truck,
    permission: 'view_shipments',
    badge: 'cupShipmentCounts',
  },
  {
    name: "Karantina",
    href: "/karantina",
    icon: ShieldX,
    permission: 'view_quarantine',
  },
  {
    name: "Sevkiyatlar",
    href: "/shipments",
    icon: Package,
    permission: 'view_general_shipments',
    subItems: [
      { name: "Sevkiyat Planları", href: "/shipments", icon: Package, permission: 'view_general_shipments' },
      { name: "Şahit Numune Deposu", href: "/shipments/sahit-numune", icon: TestTube, permission: 'view_witness_pallet_storage' },
      { name: "Şahit Numune QR Tara", href: "/shipments/sahit-numune/tara", icon: ScanLine, permission: 'view_witness_pallet_storage' },
    ],
  },
  {
    name: "Otomasyon Arıza Yönetim",
    href: "/automation-maintenance",
    icon: Zap,
    permission: 'view_automation_faults',
  },
  {
    name: "Arıza Yönetimi",
    href: "/maintenance",
    icon: Wrench,
    permission: 'view_maintenance',
  },
  {
    name: "Duruş Bakım",
    href: "/durus-bakim",
    icon: Hammer,
    permission: 'view_downtime',
  },
  {
    name: "Lot 360° İzlenebilirlik",
    href: "/lot-360",
    icon: Search,
    permission: 'view_lot_traceability',
  },
   {
    name: "Detaylı Raporlar",
    href: "/detailed-reports",
    icon: FileSpreadsheet,
    permission: 'view_detailed_reports',
  },
  {
    name: "Üretim Adetleri",
    href: "/uretim-adetleri",
    icon: FileSpreadsheet,
    permission: 'view_detailed_reports',
  },
  {
    name: "Duyurular",
    href: "/announcements",
    icon: Megaphone,
    permission: 'view_announcements',
    badge: 'announcements',
  },
  {
    name: "Yetki Yönetimi",
    href: "/permissions",
    icon: UserCog,
    permission: 'view_permissions',
  },
  {
    name: "İşlem Geçmişi (Audit Log)",
    href: "/audit-log",
    icon: History,
    permission: 'view_audit_log',
  },
  {
    name: "Ayarlar",
    href: "/settings",
    icon: Settings,
    permission: 'view_settings',
  },
  {
    name: "Sorun Bildirimleri",
    href: "/issue-tickets",
    icon: Bug,
    permission: 'view_issue_tickets',
  },
  {
    name: "Doküman Asistanı",
    href: "/document-assistant",
    icon: Bot,
    permission: 'view_document_assistant',
  },
  {
    name: "ERP Asistanı",
    href: "/production-assistant",
    icon: Bot,
    permission: 'view_production_assistant',
  },
];

const capsuleFactoryLinks: NavLink[] = [
    {
      name: "Kimyasal Depo",
      href: "/kapsul-fabrikasi/kimyasal-depo",
      icon: FlaskConical,
      permission: 'view_chemical_warehouse',
    },
    {
      name: "Üretim Depo",
      href: "/kapsul-fabrikasi/uretim-depo",
      icon: Package,
      permission: 'manage_capsule_inventory',
    },
    {
      name: "Lot Generator",
      href: "/kapsul-fabrikasi/lot-generator",
      icon: Wand2,
      permission: 'manage_chemical_lots',
    },
    {
        name: "Kapsül Rapor Sayfası",
        href: "/kapsul-fabrikasi/kapsul-raporu",
        icon: FileSpreadsheet,
        permission: 'view_detailed_reports',
    },
];

const reportingLinks: NavLink[] = [];

type CheckPermission = (permission: Permission) => boolean;
const canViewPermission = (hasPermission: CheckPermission, permission?: Permission) => !permission || (permission === 'view_own_overtime'
    ? hasPermission('view_own_overtime') || hasPermission('view_overtime')
    : permission === 'manage_overtime_email'
    ? hasPermission('view_overtime') && hasPermission('manage_overtime_email')
    : hasPermission(permission));

const canViewNavLink = (hasPermission: CheckPermission, link: NavLink) => link.name === 'Mesai'
    ? !!link.subItems?.some(item => canViewPermission(hasPermission, item.permission))
    : (link.name === 'Kalite Kontrol Formları' || link.name === 'Kalite Kontrol')
    ? !!link.subItems?.some(item => !item.permission || hasPermission(item.permission))
    : link.permission === 'view_own_overtime'
    ? hasPermission('view_overtime') || hasPermission('view_own_overtime')
    : link.permission === 'view_general_shipments'
    ? hasPermission('view_general_shipments') || hasPermission('manage_shipments') || (link.subItems ? hasPermission('view_witness_pallet_storage') || hasPermission('manage_witness_pallet_storage') : false)
    : link.permission === 'view_witness_pallet_storage'
    ? hasPermission('view_witness_pallet_storage') || hasPermission('manage_witness_pallet_storage')
    : link.permission === 'view_permissions'
    ? hasPermission('view_permissions') || hasPermission('view_registration_requests')
    : link.permission === 'view_lot_traceability'
    ? hasPermission('view_lot_traceability') || hasPermission('view_detailed_reports')
    : hasPermission(link.permission);

export function availableDashboardShortcuts(hasPermission: CheckPermission) {
  const links = [...mainFactoryLinks, ...reportingLinks, ...(hasPermission('view_kapsul_fabrikasi') ? capsuleFactoryLinks : [])];
  const options = new Map<string, { href: string; name: string; icon: React.ElementType }>();
  for (const link of links) {
    if (!canViewNavLink(hasPermission, link) || link.href === '/dashboard') continue;
    if (link.href === '/tasks') {
      options.set(link.href, link);
      if (hasPermission('view_task_calendar')) options.set('/tasks/calendar', { href: '/tasks/calendar', name: 'Takvimim', icon: Calendar });
      options.set('/notification-settings', { href: '/notification-settings', name: 'Bildirim Ayarları', icon: Settings });
    } else if (link.href === '/silahlik') {
      options.set(link.href, link);
      options.set('/silahlik/tara', { href: '/silahlik/tara', name: 'Silahlık QR Oku', icon: ScanLine });
    } else if (link.subItems) {
      for (const item of link.subItems) {
        if (canViewPermission(hasPermission, item.permission)) options.set(item.href, { ...item, icon: item.icon === Dot ? link.icon : item.icon });
      }
    } else options.set(link.href, link);
  }
  return [...options.values()].sort((a, b) => a.name.localeCompare(b.name, 'tr'));
}

export function getAllManageablePages(): { href: string; name: string; group: string }[] {
  const seen = new Set<string>();
  const list: { href: string; name: string; group: string }[] = [];
  const add = (href: string, name: string, group: string) => {
    if (!href || PROTECTED_PAGE_HREFS.has(href) || seen.has(href)) return;
    seen.add(href);
    list.push({ href, name, group });
  };
  for (const link of [...mainFactoryLinks, ...reportingLinks]) {
    if (link.href === '/tasks') {
      add('/tasks', 'Görevlerim', 'Görevler');
      add('/tasks/calendar', 'Takvimim', 'Görevler');
      add('/notification-settings', 'Bildirim Ayarları', 'Görevler');
      continue;
    }
    if (link.subItems?.length) {
      for (const sub of link.subItems) add(sub.href, sub.name, link.name);
    } else {
      add(link.href, link.name, 'Genel Sayfalar');
    }
  }
  for (const link of capsuleFactoryLinks) {
    add(link.href, link.name, 'Kapsül Fabrikası');
  }
  add('/settings', 'Ayarlar', 'Genel Sayfalar');
  return list;
}

const NavContent = ({ links }: { links: NavLink[] }) => {
    const pathname = usePathname();
    const { disabledPages } = useDisabledPages();
    const { 
        unreadAnnouncementsCount, 
        pendingQcApprovalCount, 
        pendingKfApprovalCount, 
        hasPermission,
        taskTodoCount,
        taskInProgressCount,
        taskInReviewCount
    } = useStore();

    const isSubItemActive = (subItems: NavLink['subItems']) => {
      return subItems ? subItems.some(item => pathname.startsWith(item.href)) : false;
    }

    return (
        <>
            {links.map((link) => {
                const canViewLink = canViewNavLink(hasPermission, link);
                if (!canViewLink) {
                    return null;
                }
                if (!link.subItems && link.href !== '/tasks' && isPagePathDisabled(link.href, disabledPages)) {
                    return null;
                }

                const Icon = link.icon;

                if (!Icon) {
                    return null;
                }

                if (link.href === '/tasks') {
                    const tasksHidden = isPagePathDisabled('/tasks', disabledPages);
                    const calHidden = isPagePathDisabled('/tasks/calendar', disabledPages);
                    const notifHidden = isPagePathDisabled('/notification-settings', disabledPages);
                    if (tasksHidden && calHidden && notifHidden) return null;
                    return <SidebarMenuItem key={link.name}>{!tasksHidden && <SidebarMenuButton asChild isActive={pathname === '/tasks'}><Link href="/tasks"><Icon /><span>Görevlerim</span>{taskTodoCount + taskInProgressCount + taskInReviewCount > 0 && <Badge variant="secondary" className="ml-auto">{taskTodoCount + taskInProgressCount + taskInReviewCount}</Badge>}</Link></SidebarMenuButton>}{hasPermission('view_task_calendar') && !calHidden && <SidebarMenuSub><SidebarMenuSubItem><SidebarMenuSubButton asChild isActive={pathname === '/tasks/calendar'}><Link href="/tasks/calendar"><Calendar /><span>Takvimim</span></Link></SidebarMenuSubButton></SidebarMenuSubItem></SidebarMenuSub>}{!notifHidden && <SidebarMenuSub><SidebarMenuSubItem><SidebarMenuSubButton asChild isActive={pathname === '/notification-settings'}><Link href="/notification-settings"><Settings /><span>Bildirim Ayarları</span></Link></SidebarMenuSubButton></SidebarMenuSubItem></SidebarMenuSub>}</SidebarMenuItem>;
                }
                if (link.subItems) {
                    const visibleSubItems = link.subItems.filter(sub => canViewPermission(hasPermission, sub.permission) && !isPagePathDisabled(sub.href, disabledPages));
                    if (!visibleSubItems.length) return null;
                    const isActive = isSubItemActive(visibleSubItems);
                    return (
                        <Collapsible key={link.name} asChild defaultOpen={isActive}>
                            <SidebarMenuItem>
                                <CollapsibleTrigger asChild>
                                    <SidebarMenuButton isActive={isActive} className="justify-between">
                                        <div className="flex items-center gap-2">
                                            <Icon />
                                            <span>{link.name}</span>
                                        </div>
                                        <div className="flex items-center gap-1">
                                            {link.badge === 'taskCounts' && (
                                                <div className="flex items-center gap-1 mr-1">
                                                    {taskTodoCount > 0 && <Badge variant="secondary" className="h-4 min-w-[16px] p-0 flex items-center justify-center rounded-full text-[10px] bg-slate-400 text-white">{taskTodoCount}</Badge>}
                                                    {taskInProgressCount > 0 && <Badge variant="secondary" className="h-4 min-w-[16px] p-0 flex items-center justify-center rounded-full text-[10px] bg-orange-500 text-white">{taskInProgressCount}</Badge>}
                                                    {taskInReviewCount > 0 && <Badge variant="secondary" className="h-4 min-w-[16px] p-0 flex items-center justify-center rounded-full text-[10px] bg-blue-500 text-white">{taskInReviewCount}</Badge>}
                                                </div>
                                            )}
                                            <ChevronDown className="h-4 w-4 transition-transform data-[state=open]:rotate-180" />
                                        </div>
                                    </SidebarMenuButton>
                                </CollapsibleTrigger>
                                <CollapsibleContent className="pl-6 pt-1">
                                    <SidebarMenu>
                                        {visibleSubItems.map(subItem => {
                                            const SubIcon = subItem.icon;
                                            return (
                                                <SidebarMenuItem key={subItem.name}>
                                                    <SidebarMenuButton asChild isActive={pathname === subItem.href}>
                                                        <Link href={subItem.href} className="flex items-center gap-2">
                                                            {SubIcon && <SubIcon className="h-4 w-4 text-muted-foreground" />}
                                                            <span>{subItem.name}</span>
                                                        </Link>
                                                    </SidebarMenuButton>
                                                </SidebarMenuItem>
                                            )
                                        })}
                                    </SidebarMenu>
                                </CollapsibleContent>
                            </SidebarMenuItem>
                        </Collapsible>
                    )
                }

                const isActive = pathname === link.href || (link.href !== "/dashboard" && pathname.startsWith(`${link.href}/`));

                return (
                    <SidebarMenuItem key={link.name}>
                        <SidebarMenuButton asChild isActive={isActive}>
                            <Link href={link.href} className="flex items-center justify-between w-full">
                                <div className="flex items-center gap-2">
                                    <Icon />
                                    <span>{link.name}</span>
                                </div>
                                {link.badge === 'announcements' && unreadAnnouncementsCount > 0 && (
                                    <Badge className="h-5 w-5 p-0 flex items-center justify-center rounded-full">
                                        {unreadAnnouncementsCount}
                                    </Badge>
                                )}
                                {link.badge === 'cupShipmentCounts' && (pendingQcApprovalCount > 0 || pendingKfApprovalCount > 0) && (
                                    <div className="flex items-center gap-1">
                                        {pendingQcApprovalCount > 0 && <Badge className="h-5 w-5 p-0 flex items-center justify-center rounded-full bg-yellow-500 text-black">{pendingQcApprovalCount}</Badge>}
                                        {pendingKfApprovalCount > 0 && <Badge className="h-5 w-5 p-0 flex items-center justify-center rounded-full bg-blue-500 text-white">{pendingKfApprovalCount}</Badge>}
                                    </div>
                                )}
                            </Link>
                        </SidebarMenuButton>
                    </SidebarMenuItem>
                );
            })}
        </>
    )
}

export function MainNav({ className }: { className?: string }) {
  const { hasPermission } = useStore();
  const { isMobile, setOpenMobile } = useSidebar();
  const pathname = usePathname();
  const previousPathname = React.useRef(pathname);
  React.useEffect(() => {
    const navigated = previousPathname.current !== pathname;
    previousPathname.current = pathname;
    if (isMobile && navigated) setOpenMobile(false);
  }, [pathname, isMobile, setOpenMobile]);
  const canViewCapsuleFactory = hasPermission('view_kapsul_fabrikasi');

  return (
    <SidebarMenu className={cn("w-full", className)} onClickCapture={event => {
      // Close on actual page links, including the current page; group buttons stay open.
      if (isMobile && event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey && event.target instanceof Element && event.target.closest('a[href]')) setOpenMobile(false);
    }}>
        <NavContent links={mainFactoryLinks} />
        
        {reportingLinks.length > 0 && (
            <>
                <div className="my-4">
                    <SidebarSeparator className="mx-2 my-0" />
                    <div className="px-4 py-2 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                        Raporlama
                    </div>
                </div>
                <NavContent links={reportingLinks} />
            </>
        )}

        {canViewCapsuleFactory && (
            <>
                <div className="my-4">
                    <SidebarSeparator className="mx-2 my-0" />
                    <div className="px-4 py-2 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                        Kapsül Montaj Fabrikası
                    </div>
                </div>
                <NavContent links={capsuleFactoryLinks} />
            </>
        )}
    </SidebarMenu>
  );
}
