
"use client"

import * as React from "react"
import { Canvas, useFrame } from "@react-three/fiber"
import { Text, Billboard, Plane } from "@react-three/drei"
import { useStore, type Machine, type WorkOrder } from "@/lib/store"
import { Loader2 } from "lucide-react"
import * as THREE from 'three';

const MachineBody = ({ position, color }: { position: [number, number, number], color: string }) => (
    <mesh position={position}>
        <boxGeometry args={[1.5, 2, 2.5]} />
        <meshStandardMaterial color={color} metalness={0.6} roughness={0.4} />
    </mesh>
);

const MachinePress = ({ position }: { position: [number, number, number] }) => (
    <mesh position={position}>
        <cylinderGeometry args={[0.2, 0.2, 1, 32]} />
        <meshStandardMaterial color="#64748b" metalness={0.8} roughness={0.2} />
    </mesh>
);

const MachineComponent = ({ machine, workOrder, position }: { machine: Machine; workOrder: WorkOrder | undefined; position: [number, number, number] }) => {
  const [hovered, setHover] = React.useState(false);
  const ref = React.useRef<THREE.Group>(null!);

  const color = machine.status === 'Aktif' ? '#22c55e' : '#ef4444'; // green, red

  useFrame((state, delta) => {
    if (ref.current) {
        const scale = hovered ? 1.05 : 1;
        ref.current.scale.lerp(new THREE.Vector3(scale, scale, scale), 0.1);
    }
  });
  
  const totalProduction = workOrder ? (workOrder.producedByDepartment?.[machine.department] || 0) : 0;
  
  return (
    <group 
        position={position} 
        ref={ref}
        onPointerOver={(e) => { e.stopPropagation(); setHover(true); }}
        onPointerOut={() => setHover(false)}
    >
        {/* Base of the machine */}
        <mesh position={[0, 0.1, 0]}>
            <boxGeometry args={[2, 0.2, 3]} />
            <meshStandardMaterial color="#475569" />
        </mesh>

        {/* Main body */}
        <MachineBody position={[0, 1.1, 0]} color={color} />
        
        {/* Press mechanism */}
        <MachinePress position={[0, 2.5, 0]} />

        {/* Info Billboard */}
        <Billboard position={[0, 3.5, 0]}>
            <Text
                fontSize={0.25}
                color="white"
                anchorX="center"
                outlineWidth={0.02}
                outlineColor="#000"
            >
                {machine.name}
            </Text>
            <group position={[0, -0.6, 0]}>
                <mesh>
                    <planeGeometry args={[2, 0.8]} />
                    <meshBasicMaterial color="#27272a" transparent opacity={0.7} />
                </mesh>
                <Text
                    position={[0, 0.25, 0.01]}
                    fontSize={0.15}
                    color="white"
                    anchorX="center"
                    anchorY="top"
                >
                    {workOrder?.id_custom || "İş Emri Yok"}
                </Text>
                <Text
                    position={[0, -0.1, 0.01]}
                    fontSize={0.2}
                    color="#38bdf8" // sky-400
                    anchorX="center"
                    anchorY="middle"
                >
                    {totalProduction.toLocaleString()} adet
                </Text>
            </group>
        </Billboard>
    </group>
  )
}

function HumanFigure({ path }: { path: THREE.Vector3[] }) {
    const ref = React.useRef<THREE.Group>(null!);
    const time = React.useRef(Math.random() * 100);

    const curve = React.useMemo(() => new THREE.CatmullRomCurve3(path, true), [path]);

    useFrame((state, delta) => {
        time.current += delta * 0.1; // Adjust speed here
        const t = time.current % 1;
        const position = curve.getPointAt(t);
        const tangent = curve.getTangentAt(t).normalize();
        
        if (ref.current) {
            ref.current.position.copy(position);
            const lookAtPosition = position.clone().add(tangent);
            ref.current.lookAt(lookAtPosition);
        }
    });

    return (
        <group ref={ref}>
            <mesh>
                <boxGeometry args={[0.4, 1.7, 0.3]} />
                <meshStandardMaterial color="#64748b" /> 
            </mesh>
        </group>
    );
}

export default function FactoryViewPage() {
  const { 
      machines, 
      departments, 
      hats,
      workOrders,
      dataLoaded, 
      fetchMachines,
      fetchDepartments,
      fetchHats,
      fetchWorkOrders,
  } = useStore();

  React.useEffect(() => {
    fetchMachines();
    fetchDepartments();
    fetchHats();
    fetchWorkOrders();
  }, [fetchMachines, fetchDepartments, fetchHats, fetchWorkOrders]);

  const allDataLoaded = dataLoaded.machines && dataLoaded.departments && dataLoaded.hats && dataLoaded.workOrders;

  const layout = React.useMemo(() => {
    if (!allDataLoaded) return [];

    const sortedHats = [...hats].sort((a, b) => a.name.localeCompare(b.name));
    
    let hatOffsetZ = 0;
    const hatSpacing = 15;

    return sortedHats.map(hat => {
      const sortedDepartments = departments
        .filter(d => d.hat === hat.name)
        .sort((a, b) => a.sortOrder - b.sortOrder);
      
      let deptOffsetX = - (sortedDepartments.length * 6) / 2;
      const departmentLayouts = sortedDepartments.map(dept => {
        const machinesInDept = machines.filter(m => m.department === dept.name);
        
        const machineLayouts = machinesInDept.map((machine, machineIndex) => {
            const activeWorkOrder = workOrders.find(wo => wo.hat === hat.name && wo.status === 'Devam Ediyor');
            return {
                machine,
                workOrder: activeWorkOrder,
                position: [deptOffsetX + machineIndex * 4, 0, hatOffsetZ] as [number, number, number]
            }
        });

        const deptLayout = {
            department: dept,
            position: [deptOffsetX + (machinesInDept.length * 4 - 4) / 2, 4.5, hatOffsetZ] as [number, number, number],
            machines: machineLayouts,
        };
        deptOffsetX += machinesInDept.length * 4 + 4;
        return deptLayout;
      });

      const hatLayout = {
          hat,
          position: [0, 6, hatOffsetZ] as [number, number, number],
          departments: departmentLayouts,
          width: deptOffsetX + (sortedDepartments.length * 6) / 2
      };
      
      hatOffsetZ += hatSpacing;

      return hatLayout;
    });
  }, [allDataLoaded, machines, departments, hats, workOrders]);

  if (!allDataLoaded) {
    return (
        <div className="flex h-[calc(100vh-200px)] w-full items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin" />
            <p className="ml-2">Fabrika verileri yükleniyor...</p>
        </div>
    );
  }

  const humanPaths = [
      [new THREE.Vector3(-20, 0, 5), new THREE.Vector3(20, 0, 5), new THREE.Vector3(20, 0, 20), new THREE.Vector3(-20, 0, 20)],
      [new THREE.Vector3(-15, 0, 2), new THREE.Vector3(15, 0, 2), new THREE.Vector3(15, 0, 18), new THREE.Vector3(-15, 0, 18)],
  ];

  return (
    <div className="h-[calc(100vh-120px)] w-full rounded-lg border bg-slate-800">
      <Canvas camera={{ position: [0, 25, 40], fov: 50 }}>
        <ambientLight intensity={1.2} />
        <directionalLight position={[10, 20, 5]} intensity={1.5} castShadow />
        <directionalLight position={[-10, 20, -5]} intensity={0.8} />
        
        <Plane args={[100, 100]} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]}>
            <meshStandardMaterial color="#334155" />
        </Plane>
        
        {layout.map((hatLayout) => (
            <React.Fragment key={hatLayout.hat.id}>
                <Text
                    position={[hatLayout.position[0], 6, hatLayout.position[2] + 4]}
                    fontSize={1.2}
                    color="#94a3b8"
                    anchorX="center"
                    rotation={[-Math.PI / 2, 0, 0]}
                    outlineWidth={0.05}
                    outlineColor="#1e293b"
                >
                    {hatLayout.hat.name.toUpperCase()}
                </Text>
                {hatLayout.departments.map((deptLayout) => (
                    <React.Fragment key={deptLayout.department.id}>
                         <Text
                            position={deptLayout.position}
                            fontSize={0.6}
                            color="#e2e8f0" // slate-200
                            anchorX="center"
                            anchorY="middle"
                            outlineWidth={0.03}
                            outlineColor="#1e293b"
                        >
                            {deptLayout.department.name}
                        </Text>
                        {deptLayout.machines.map(machineLayout => (
                            <MachineComponent 
                                key={machineLayout.machine.id}
                                machine={machineLayout.machine}
                                workOrder={machineLayout.workOrder}
                                position={machineLayout.position}
                            />
                        ))}
                    </React.Fragment>
                ))}
            </React.Fragment>
        ))}

        <HumanFigure path={humanPaths[0]}/>
        <HumanFigure path={humanPaths[1]}/>

      </Canvas>
    </div>
  )
}
