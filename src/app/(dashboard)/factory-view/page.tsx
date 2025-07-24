
"use client"

import * as React from "react"
import { Canvas } from "@react-three/fiber"
import { OrbitControls, Box, Text } from "@react-three/drei"
import { useStore, type Machine } from "@/lib/store"
import { Loader2 } from "lucide-react"

function MachineBox({ machine, position }: { machine: Machine; position: [number, number, number] }) {
  const [hovered, setHover] = React.useState(false)
  const [active, setActive] = React.useState(false)

  const color = machine.status === 'Aktif' ? 'green' : 'red';

  return (
    <group position={position}>
      <Box
        args={[2, 2, 3]} // Box dimensions (width, height, depth)
        onClick={() => setActive(!active)}
        onPointerOver={() => setHover(true)}
        onPointerOut={() => setHover(false)}
      >
        <meshStandardMaterial color={hovered ? 'hotpink' : color} />
      </Box>
      <Text
        position={[0, 1.5, 0]}
        fontSize={0.3}
        color="white"
        anchorX="center"
        anchorY="middle"
      >
        {machine.name}
      </Text>
    </group>
  )
}

export default function FactoryViewPage() {
  const { machines, dataLoaded, fetchMachines } = useStore();

  React.useEffect(() => {
    fetchMachines();
  }, [fetchMachines]);
  
  if (!dataLoaded.machines) {
    return (
        <div className="flex h-[calc(100vh-200px)] w-full items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin" />
            <p className="ml-2">Makineler yükleniyor...</p>
        </div>
    );
  }

  return (
    <div className="h-[calc(100vh-120px)] w-full rounded-lg border">
      <Canvas camera={{ position: [0, 5, 15], fov: 50 }}>
        <ambientLight intensity={0.5} />
        <spotLight position={[10, 15, 10]} angle={0.3} />
        
        {/* Ground */}
        <Box args={[40, 0.2, 40]} position={[0, -1.1, 0]}>
            <meshStandardMaterial color="gray" />
        </Box>
        
        {/* Render machines */}
        {machines.map((machine, index) => (
          <MachineBox
            key={machine.id}
            machine={machine}
            position={[(index % 10 - 4.5) * 3, 0, Math.floor(index / 10) * -5]}
          />
        ))}

        <OrbitControls />
      </Canvas>
    </div>
  )
}
