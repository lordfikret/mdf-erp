
"use client"

import * as React from "react"
import { Canvas, useFrame } from "@react-three/fiber"
import { Text, Billboard, Plane, Box } from "@react-three/drei"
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

const MachineControlPanel = ({ position }: { position: [number, number, number] }) => (
    <mesh position={position}>
        <boxGeometry args={[0.4, 0.6, 0.5]} />
        <meshStandardMaterial color="#334155" />
    </mesh>
);

const MachinePipe = ({ position, rotation }: { position: [number, number, number], rotation: [number, number, number] }) => (
     <mesh position={position} rotation={rotation}>
        <cylinderGeometry args={[0.1, 0.1, 1.5, 16]} />
        <meshStandardMaterial color="#94a3b8" metalness={0.5} roughness={0.5} />
    </mesh>
);


const MachineComponent = ({ machine, workOrder, position }: { machine: Machine; workOrder: WorkOrder | undefined; position: [number, number, number] }) => {
  const groupRef = React.useRef<THREE.Group>(null!);
  const [hovered, setHovered] = React.useState(false);

  const color = machine.status === 'Aktif' ? '#22c55e' : '#ef4444'; // green, red
  const totalProduction = workOrder ? (workOrder.producedByDepartment?.[machine.department] || 0) : 0;
  
  useFrame(() => {
    if (groupRef.current) {
        const targetScale = hovered ? 1.05 : 1;
        groupRef.current.scale.lerp(new THREE.Vector3(targetScale, targetScale, targetScale), 0.1);
    }
  });

  return (
    <group 
        position={position} 
        ref={groupRef}
        onPointerOver={(e) => { e.stopPropagation(); setHovered(true); }}
        onPointerOut={() => setHovered(false)}
    >
        {/* Base of the machine */}
        <mesh position={[0, 0.1, 0]}>
            <boxGeometry args={[2, 0.2, 3]} />
            <meshStandardMaterial color="#475569" />
        </mesh>

        {/* Main body */}
        <MachineBody position={[0, 1.1, 0]} color={color} />
        
        {/* Details */}
        <MachinePress position={[0, 2.5, 0]} />
        <MachineControlPanel position={[-0.95, 1, 0]} />
        <MachinePipe position={[0.95, 1.8, 0]} rotation={[0, 0, Math.PI / 2]} />
        <MachinePipe position={[0.95, 0.5, 0.8]} rotation={[0, 0, Math.PI / 2]} />

        {/* Static Name Billboard */}
         <Billboard position={[0, 3, 0]}>
            <Text
                fontSize={0.25}
                color="white"
                anchorX="center"
                outlineWidth={0.02}
                outlineColor="#0f172a"
            >
                {machine.name}
            </Text>
        </Billboard>
        
        {/* Hover Info Billboard */}
        {hovered && (
            <Billboard position={[0, 4.2, 0]}>
                <Plane args={[3, 1.5]} material-color="#1e293b" material-opacity={0.9} material-transparent />
                <Text
                    position={[0, 0.5, 0.01]}
                    fontSize={0.25}
                    color="#e2e8f0" // slate-200
                    anchorX="center"
                    anchorY="top"
                >
                    {workOrder?.id_custom || "İş Emri Yok"}
                </Text>
                <Text
                    position={[0, -0.3, 0.01]}
                    fontSize={0.3}
                    color="#38bdf8" // sky-400
                    anchorX="center"
                    anchorY="middle"
                >
                    {totalProduction.toLocaleString()} adet
                </Text>
            </Billboard>
        )}
    </group>
  )
}

function HumanFigure({ path, speed }: { path: THREE.Vector3[], speed: number }) {
    const ref = React.useRef<THREE.Group>(null!);
    const time = React.useRef(Math.random() * 100);

    const curve = React.useMemo(() => new THREE.CatmullRomCurve3(path, true), [path]);

    useFrame((state, delta) => {
        time.current += delta * speed;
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
        <group ref={ref} scale={[0.8, 0.8, 0.8]}>
            <mesh position={[0, 0.85, 0]}>
                <boxGeometry args={[0.4, 1.7, 0.3]} />
                <meshStandardMaterial color="#64748b" /> 
            </mesh>
        </group>
    );
}

function Forklift({ path, speed, color }: { path: THREE.Vector3[], speed: number, color: string }) {
    const ref = React.useRef<THREE.Group>(null!);
    const time = React.useRef(Math.random() * 100);
    const curve = React.useMemo(() => new THREE.CatmullRomCurve3(path, true), [path]);

    useFrame((state, delta) => {
        time.current += delta * speed;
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
            {/* Body */}
            <mesh position={[0, 0.5, 0]}>
                <boxGeometry args={[1, 1, 1.5]} />
                <meshStandardMaterial color={color} />
            </mesh>
            {/* Cabin */}
            <mesh position={[0, 1.25, -0.25]}>
                <boxGeometry args={[0.8, 0.5, 0.8]} />
                <meshStandardMaterial color="#a1a1aa" transparent opacity={0.5} />
            </mesh>
             {/* Forks */}
            <mesh position={[0, 0.25, 1.25]}>
                <boxGeometry args={[0.6, 0.1, 1]} />
                <meshStandardMaterial color="#475569" />
            </mesh>
        </group>
    )
}

const ConveyorBelt = ({ start, end, width = 1 }: { start: THREE.Vector3, end: THREE.Vector3, width?: number }) => {
    const beltRef = React.useRef<THREE.Mesh>(null!);
    const length = start.distanceTo(end);
    const midPoint = new THREE.Vector3().addVectors(start, end).multiplyScalar(0.5);
    const angle = Math.atan2(end.x - start.x, end.z - start.z);

    return (
        <group position={midPoint} rotation={[0, -angle + Math.PI/2, 0]}>
            <mesh ref={beltRef} position={[0, 0.2, 0]}>
                <boxGeometry args={[length, 0.1, width]} />
                <meshStandardMaterial color="#374151" />
            </mesh>
            <MovingProducts length={length} width={width} />
        </group>
    );
};

const MovingProducts = ({ length, width }: { length: number, width: number }) => {
    const instancedMeshRef = React.useRef<THREE.InstancedMesh>(null!);
    const count = 10;
    const dummy = React.useMemo(() => new THREE.Object3D(), []);

    useFrame(state => {
        if (!instancedMeshRef.current) return;
        const time = state.clock.getElapsedTime();
        for (let i = 0; i < count; i++) {
            const x = ((time * 0.15 + i * (length / count)) % length) - length / 2;
            dummy.position.set(x, 0.1, (Math.random() - 0.5) * (width * 0.7));
            dummy.updateMatrix();
            instancedMeshRef.current.setMatrixAt(i, dummy.matrix);
        }
        instancedMeshRef.current.instanceMatrix.needsUpdate = true;
    });

    return (
        <instancedMesh ref={instancedMeshRef} args={[undefined, undefined, count]}>
            <boxGeometry args={[0.4, 0.4, 0.4]} />
            <meshStandardMaterial color="#a16207" />
        </instancedMesh>
    );
};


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
      
      const hatTotalWidth = sortedDepartments.reduce((total, dept) => {
        const machinesInDept = machines.filter(m => m.department === dept.name);
        return total + (machinesInDept.length * 4) + (machinesInDept.length > 0 ? 4 : 0);
      }, 0) - 4; // Subtract last spacing

      let deptOffsetX = -hatTotalWidth / 2;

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
        deptOffsetX += machinesInDept.length * 4 + 4; // Add spacing for next department
        return deptLayout;
      });

      const hatLayout = {
          hat,
          position: [0, 6, hatOffsetZ] as [number, number, number],
          departments: departmentLayouts,
      };
      
      hatOffsetZ += hatSpacing;

      return hatLayout;
    });
  }, [allDataLoaded, machines, departments, hats, workOrders]);

  if (!allDataLoaded) {
    return (
        <div className="flex h-[calc(100vh-120px)] w-full items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin" />
            <p className="ml-2">Fabrika verileri yükleniyor...</p>
        </div>
    );
  }

  const humanPaths = [
      [new THREE.Vector3(-20, 0, 5), new THREE.Vector3(20, 0, 5), new THREE.Vector3(20, 0, 8), new THREE.Vector3(-20, 0, 8)],
      [new THREE.Vector3(-18, 0, 20), new THREE.Vector3(18, 0, 20), new THREE.Vector3(18, 0, 23), new THREE.Vector3(-18, 0, 23)],
      [new THREE.Vector3(-22, 0, 35), new THREE.Vector3(22, 0, 35), new THREE.Vector3(22, 0, 38), new THREE.Vector3(-22, 0, 38)],
      [new THREE.Vector3(25, 0, 0), new THREE.Vector3(25, 0, 40)],
      [new THREE.Vector3(-25, 0, 40), new THREE.Vector3(-25, 0, 0)],
  ];
  
  const forkliftPaths = [
      [new THREE.Vector3(30, 0, 0), new THREE.Vector3(30, 0, 45), new THREE.Vector3(-30, 0, 45), new THREE.Vector3(-30, 0, 0)],
      [new THREE.Vector3(0, 0, -5), new THREE.Vector3(35, 0, -5), new THREE.Vector3(35, 0, 50), new THREE.Vector3(0, 0, 50)],
  ];

  return (
    <div className="h-[calc(100vh-120px)] w-full rounded-lg border bg-slate-800">
      <Canvas camera={{ position: [0, 30, 50], fov: 60 }} shadows>
        <ambientLight intensity={1.5} />
        <directionalLight position={[10, 20, 5]} intensity={2} castShadow shadow-mapSize={[2048, 2048]} />
        <directionalLight position={[-10, 20, -5]} intensity={1} />
        
        <Plane args={[100, 100]} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]} receiveShadow>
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
                {hatLayout.departments.map((deptLayout, deptIndex) => (
                    <React.Fragment key={deptLayout.department.id}>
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

                {/* Conveyor Belts */}
                {hatLayout.departments.length > 1 && hatLayout.departments.map((deptLayout, index) => {
                    if (index < hatLayout.departments.length - 1) {
                        const currentDeptEndMachine = deptLayout.machines[deptLayout.machines.length - 1];
                        const nextDeptStartMachine = hatLayout.departments[index + 1].machines[0];
                        if (currentDeptEndMachine && nextDeptStartMachine) {
                             const startPoint = new THREE.Vector3(currentDeptEndMachine.position[0] + 2, 0.2, currentDeptEndMachine.position[2]);
                             const endPoint = new THREE.Vector3(nextDeptStartMachine.position[0] - 2, 0.2, nextDeptStartMachine.position[2]);
                             return <ConveyorBelt key={`conveyor-${deptLayout.department.id}`} start={startPoint} end={endPoint} />;
                        }
                    }
                    return null;
                })}
            </React.Fragment>
        ))}

        {/* Generate People */}
        {Array.from({ length: 25 }).map((_, i) => (
            <HumanFigure key={`human-${i}`} path={humanPaths[i % humanPaths.length]} speed={0.05 + Math.random() * 0.05} />
        ))}
        
        {/* Generate Forklifts */}
        <Forklift path={forkliftPaths[0]} speed={0.03} color="#f59e0b" />
        <Forklift path={forkliftPaths[1]} speed={0.04} color="#ef4444" />

      </Canvas>
    </div>
  )
}
