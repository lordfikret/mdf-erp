
"use client"

import * as React from "react"
import { useStore, type RolePermission, type PermissionKey } from "@/lib/store"
import { ALL_PERMISSIONS } from "@/lib/data"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CardFooter
} from "@/components/ui/card"
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import { useToast } from "@/hooks/use-toast"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { ShieldAlert } from "lucide-react"

const ROLES: RolePermission['id'][] = ['Admin', 'Yönetici', 'Usta', 'Operatör'];

const PERMISSION_GROUPS = {
    "Sayfa Görüntüleme Yetkileri": Object.entries(ALL_PERMISSIONS).filter(([key]) => key.startsWith('view_')),
    "Eylem Yetkileri": Object.entries(ALL_PERMISSIONS).filter(([key]) => key.startsWith('manage_')),
};

function PermissionEditor({ role }: { role: RolePermission['id'] }) {
    const { rolePermissions, updateRolePermissions, currentUserPermissions } = useStore();
    const { toast } = useToast();
    const [permissions, setPermissions] = React.useState<RolePermission['permissions']>({});
    const [isSaving, setIsSaving] = React.useState(false);

    React.useEffect(() => {
        const rolePerms = rolePermissions.find(p => p.id === role);
        if (rolePerms) {
            setPermissions(rolePerms.permissions);
        }
    }, [role, rolePermissions]);

    const handlePermissionChange = (key: PermissionKey, checked: boolean) => {
        setPermissions(prev => ({
            ...prev,
            [key]: checked,
        }));
    };

    const handleSave = async () => {
        setIsSaving(true);
        await updateRolePermissions(role, permissions);
        setIsSaving(false);
        toast({
            title: "Başarılı!",
            description: `"${role}" rolünün yetkileri güncellendi.`,
        });
    };

    const canManagePermissions = currentUserPermissions?.['manage_permissions'] ?? false;

    return (
        <Card>
            <CardHeader>
                <CardTitle>{role} Rolü Yetkileri</CardTitle>
                <CardDescription>
                    Bu rolün uygulama içindeki erişim haklarını ve yapabileceği işlemleri buradan belirleyebilirsiniz.
                </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
                {Object.entries(PERMISSION_GROUPS).map(([groupTitle, groupPermissions]) => (
                    <div key={groupTitle}>
                        <h4 className="text-lg font-semibold mb-4 border-b pb-2">{groupTitle}</h4>
                        <ScrollArea className="h-64">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-1">
                            {groupPermissions.map(([key, label]) => (
                                <div key={key} className="flex items-center space-x-3">
                                    <Checkbox
                                        id={`${role}-${key}`}
                                        checked={permissions[key as PermissionKey] || false}
                                        onCheckedChange={(checked) => handlePermissionChange(key as PermissionKey, !!checked)}
                                        disabled={!canManagePermissions || isSaving || role === 'Admin'}
                                    />
                                    <Label htmlFor={`${role}-${key}`} className="font-normal cursor-pointer">
                                        {label}
                                    </Label>
                                </div>
                            ))}
                            </div>
                        </ScrollArea>
                    </div>
                ))}
                {role === 'Admin' && (
                     <Alert variant="destructive">
                        <ShieldAlert className="h-4 w-4" />
                        <AlertTitle>Değiştirilemez Rol</AlertTitle>
                        <AlertDescription>
                           Admin rolü, sistemin kararlılığı için tüm yetkilere sahiptir ve bu yetkiler değiştirilemez.
                        </AlertDescription>
                    </Alert>
                )}
            </CardContent>
            {role !== 'Admin' && canManagePermissions && (
                 <CardFooter>
                    <Button onClick={handleSave} disabled={isSaving}>
                        {isSaving ? "Kaydediliyor..." : "Yetkileri Kaydet"}
                    </Button>
                </CardFooter>
            )}
        </Card>
    );
}


export default function PermissionsPage() {
    const { currentUserPermissions } = useStore();
    const canManagePermissions = currentUserPermissions?.['manage_permissions'] ?? false;
    const currentUserRole = useStore(state => state.currentUser?.role);

    if (!currentUserPermissions) {
        return <div>Yükleniyor...</div>;
    }
    
    if (!canManagePermissions) {
        return (
             <div>
                <div className="mb-8">
                    <h1 className="text-3xl font-bold">Yetkilerim</h1>
                    <p className="text-muted-foreground">
                        Mevcut rolünüze ({currentUserRole}) atanmış olan yetkilerin listesi aşağıdadır.
                    </p>
                </div>
                <Card>
                    <CardHeader>
                        <CardTitle>Rol Yetkileri: {currentUserRole}</CardTitle>
                    </CardHeader>
                    <CardContent>
                         <ScrollArea className="h-[calc(100vh-280px)]">
                            <ul className="space-y-2 list-disc pl-5">
                                {Object.entries(currentUserPermissions)
                                    .filter(([, value]) => value === true)
                                    .map(([key]) => (
                                    <li key={key} className="text-sm">
                                        {ALL_PERMISSIONS[key as PermissionKey]}
                                    </li>
                                ))}
                            </ul>
                        </ScrollArea>
                    </CardContent>
                </Card>
            </div>
        )
    }

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="text-3xl font-bold">Yetki Yönetimi</h1>
        <p className="text-muted-foreground">
            Kullanıcı rollerinin uygulama içerisindeki erişim haklarını yönetin.
        </p>
      </div>
       <Tabs defaultValue={ROLES[0]} className="w-full">
          <TabsList className="grid w-full grid-cols-4">
            {ROLES.map(role => (
                <TabsTrigger key={role} value={role}>{role}</TabsTrigger>
            ))}
          </TabsList>
          {ROLES.map(role => (
            <TabsContent key={role} value={role}>
                <PermissionEditor role={role} />
            </TabsContent>
          ))}
        </Tabs>
    </div>
  )
}
