
"use client"

import * as React from "react"
import { Canvas, useFrame } from "@react-three/fiber"
import { OrbitControls, Box, Text, Plane, Billboard } from "@react-three/drei"
import { useStore, type Machine, type WorkOrder, type Department, type Hat, type Category } from "@/lib/store"
import { Loader2 } from "lucide-react"
import * as THREE from 'three';

const MachineComponent = ({ machine, workOrder, position }: { machine: Machine; workOrder: WorkOrder | undefined; position: [number, number, number] }) => {
  const [hovered, setHover] = React.useState(false)
  const ref = React.useRef<THREE.Mesh>(null!);

  const color = machine.status === 'Aktif' ? '#22c55e' : '#ef4444'; // green, red

  useFrame((state, delta) => {
    if (ref.current) {
        ref.current.scale.x = THREE.MathUtils.lerp(ref.current.scale.x, hovered ? 1.1 : 1, 0.1);
        ref.current.scale.y = THREE.MathUtils.lerp(ref.current.scale.y, hovered ? 1.1 : 1, 0.1);
        ref.current.scale.z = THREE.MathUtils.lerp(ref.current.scale.z, hovered ? 1.1 : 1, 0.1);
    }
  });
  
  const totalProduction = workOrder ? (workOrder.producedByDepartment?.[machine.department] || 0) : 0;
  
  return (
    <group position={position}>
      <Box
        ref={ref}
        args={[2, 2, 3]}
        onPointerOver={(e) => { e.stopPropagation(); setHover(true); }}
        onPointerOut={() => setHover(false)}
      >
        <meshStandardMaterial color={color} roughness={0.5} metalness={0.5} />
      </Box>
       <Billboard>
        <Text
            position={[0, 1.8, 0]}
            fontSize={0.25}
            color="white"
            anchorX="center"
          >
            {machine.name}
          </Text>
         <group>
            <Box args={[1.8, 0.8, 0.1]} position={[0, 2.7, 0]}>
                <meshStandardMaterial color="#333" />
            </Box>
            <Text
              position={[0, 2.9, 0.1]}
              fontSize={0.15}
              color="white"
              anchorX="center"
              anchorY="top"
            >
              {workOrder?.id_custom || "İş Emri Yok"}
            </Text>
             <Text
              position={[0, 2.6, 0.1]}
              fontSize={0.2}
              color="#0ea5e9" // blue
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

function HumanFigure({ initialPosition, path }: { initialPosition: [number, number, number], path: THREE.Vector3[] }) {
    const ref = React.useRef<THREE.Group>(null!);
    const time = React.useRef(Math.random() * 100);

    const curve = React.useMemo(() => new THREE.CatmullRomCurve3(path, true), [path]);

    useFrame((state, delta) => {
        time.current += delta * 0.05; // Adjust speed here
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
        <group ref={ref} position={initialPosition}>
            <Box args={[0.4, 1.7, 0.3]}>
                <meshStandardMaterial color="#64748b" /> 
            </Box>
        </group>
    );
}

export default function FactoryViewPage() {
  const { 
      machines, 
      departments, 
      hats, 
      categories,
      workOrders,
      dataLoaded, 
      fetchMachines,
      fetchDepartments,
      fetchHats,
      fetchCategories,
      fetchWorkOrders,
  } = useStore();

  React.useEffect(() => {
    fetchMachines();
    fetchDepartments();
    fetchHats();
    fetchCategories();
    fetchWorkOrders();
  }, [fetchMachines, fetchDepartments, fetchHats, fetchCategories, fetchWorkOrders]);

  const allDataLoaded = dataLoaded.machines && dataLoaded.departments && dataLoaded.hats && dataLoaded.categories && dataLoaded.workOrders;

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
                position: [deptOffsetX + machineIndex * 4, 1, hatOffsetZ] as [number, number, number]
            }
        });

        const deptLayout = {
            department: dept,
            position: [deptOffsetX + (machinesInDept.length * 4 - 4) / 2, 4, hatOffsetZ] as [number, number, number],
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
    <div className="h-[calc(100vh-120px)] w-full rounded-lg border">
      <Canvas camera={{ position: [0, 20, 35], fov: 50 }}>
        <ambientLight intensity={1.5} />
        <directionalLight position={[10, 20, 5]} intensity={1} castShadow />
        <directionalLight position={[-10, 20, -5]} intensity={0.5} />
        
        <Plane args={[100, 100]} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]}>
            <meshStandardMaterial color="#444" />
        </Plane>
        
        {layout.map((hatLayout) => (
            <React.Fragment key={hatLayout.hat.id}>
                <Text
                    position={hatLayout.position}
                    fontSize={1.2}
                    color="#fff"
                    anchorX="center"
                    rotation={[-Math.PI / 2, 0, 0]}
                >
                    {hatLayout.hat.name.toUpperCase()}
                </Text>
                {hatLayout.departments.map((deptLayout) => (
                    <React.Fragment key={deptLayout.department.id}>
                         <Text
                            position={deptLayout.position}
                            fontSize={0.6}
                            color="#94a3b8" // slate-400
                            anchorX="center"
                            anchorY="middle"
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

        <HumanFigure initialPosition={[-20, 0, 5]} path={humanPaths[0]}/>
        <HumanFigure initialPosition={[15, 0, 18]} path={humanPaths[1]}/>

        <OrbitControls 
            target={[0, 0, 15]}
            maxPolarAngle={Math.PI / 2 - 0.1} // Prevent looking from below
            minDistance={10}
            maxDistance={80}
        />
      </Canvas>
    </div>
  )
}
