import { Component, Suspense, useMemo, useRef, useState, type ReactNode } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { ArrowUpRight, Box, CircleDot, Expand, MoveUpRight, RotateCcw } from 'lucide-react';
import type { Supplier } from '../data';

type Props = { suppliers: Supplier[]; large?: boolean };
const nodePositions: [number,number,number][] = [[2.05,0.85,0.1],[-2.15,0.3,-0.15],[0.2,-1.65,1.0]];
const tint = ['#6c9dfb','#ae88ff','#45decf'];

function Connector({ to, color }: { to: [number,number,number]; color: string }) {
  const { midpoint, length, quaternion } = useMemo(() => {
    const start = new THREE.Vector3(0, 0, 0);
    const end = new THREE.Vector3(...to);
    const direction = end.clone().sub(start);
    const quaternion = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0), direction.clone().normalize());
    return { midpoint: direction.clone().multiplyScalar(0.5), length: direction.length(), quaternion };
  },[to]);
  return <mesh position={midpoint.toArray()} quaternion={quaternion}>
    <cylinderGeometry args={[0.012,0.012,length,7]} />
    <meshBasicMaterial color={color} transparent opacity={0.48}/>
  </mesh>;
}
function Scene({ suppliers, selected, onSelect, pause, angle }: { suppliers: Supplier[]; selected: string|null; onSelect: (code:string)=>void; pause:boolean; angle:{x:number;y:number} }) {
  const group = useRef<THREE.Group>(null);
  const center = useRef<THREE.Mesh>(null);
  useFrame(({ clock }, dt) => {
    if (group.current) {
      group.current.rotation.x += (angle.x - group.current.rotation.x) * Math.min(1,dt*7);
      if (pause) group.current.rotation.y += (angle.y - group.current.rotation.y) * Math.min(1,dt*7);
      else group.current.rotation.y += dt * 0.08;
    }
    if (!pause && center.current) center.current.scale.setScalar(1 + Math.sin(clock.elapsedTime*1.1)*0.025);
  });
  return <>
    <ambientLight intensity={0.4}/>
    <pointLight position={[3,2,4]} intensity={30} distance={8} color="#95b2ff"/>
    <pointLight position={[-2,-2,1]} intensity={24} distance={8} color="#6bffd9"/>
    <group ref={group} rotation={[0.18,0.3,-0.09]}>
      <mesh ref={center}>
        <icosahedronGeometry args={[0.8,4]}/>
        <meshPhysicalMaterial color="#5252c8" emissive="#4742b6" emissiveIntensity={0.45} metalness={0.56} roughness={0.25} clearcoat={0.85}/>
      </mesh>
      <mesh>
        <icosahedronGeometry args={[0.835,2]}/>
        <meshBasicMaterial color="#c7b7ff" wireframe transparent opacity={0.24}/>
      </mesh>
      <mesh rotation={[0.55,0.18,0.45]}>
        <torusGeometry args={[1.45,0.009,8,100]}/>
        <meshBasicMaterial color="#9275ed" transparent opacity={0.38}/>
      </mesh>
      <mesh rotation={[1.3,0.6,0.3]}>
        <torusGeometry args={[2.1,0.006,8,100]}/>
        <meshBasicMaterial color="#42d9cd" transparent opacity={0.2}/>
      </mesh>
      {nodePositions.map((pos,i) => {
        const supplier = suppliers[i];
        if (!supplier) return null;
        const isSelected = selected === supplier.code;
        return <group key={supplier.code}>
          <Connector to={pos} color={tint[i]}/>
          <mesh position={pos} onClick={(e) => { e.stopPropagation(); onSelect(supplier.code); }}
            onPointerOver={() => { document.body.style.cursor='pointer'; }}
            onPointerOut={() => { document.body.style.cursor=''; }}>
            <sphereGeometry args={[isSelected?0.22:0.17,24,24]}/>
            <meshStandardMaterial color={tint[i]} emissive={tint[i]} emissiveIntensity={isSelected?1.15:0.55} metalness={0.28} roughness={0.18}/>
          </mesh>
          <mesh position={pos}>
            <sphereGeometry args={[isSelected?0.32:0.25,18,18]}/>
            <meshBasicMaterial color={tint[i]} transparent opacity={0.13} depthWrite={false}/>
          </mesh>
        </group>;
      })}
    </group>
  </>;
}
class SceneError extends Component<{ children:ReactNode; fallback:ReactNode },{ error:boolean }> {
  state = { error:false };
  static getDerivedStateFromError() { return { error:true }; }
  render() { return this.state.error ? this.props.fallback : this.props.children; }
}
export default function SupplyNetwork({ suppliers, large=false }: Props) {
  const [selected,setSelected] = useState<string|null>(null);
  const [angle,setAngle] = useState({x:0.18,y:0.3});
  const [dragging,setDragging] = useState(false);
  const pointer = useRef<{x:number;y:number}|null>(null);
  const [enabled,setEnabled] = useState(() => !window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const active = suppliers.find(s=>s.code===selected) ?? suppliers[0];
  const fallback = <div className="network-fallback"><div className="orbit-stack"><span/><span/><span/><div className="orbit-core"><CircleDot size={42}/></div></div><p>Abstract supply network</p></div>;
  return <div className={`network ${large?'network-large':''}`}>
    <div className="network-top">
      <span className="network-marker"><span className="live-dot"/> SYSTEM TOPOLOGY</span>
      <button type="button" className="icon-chip" onClick={()=>setEnabled(e=>!e)} title={enabled?'Disable animated 3D':'Enable animated 3D'} aria-label={enabled?'Disable animated 3D':'Enable animated 3D'}>
        {enabled?<Expand size={16}/>:<RotateCcw size={16}/>}
      </button>
    </div>
    <div className="scene-area" onPointerDown={e=>{pointer.current={x:e.clientX,y:e.clientY};setDragging(true);}}
      onPointerMove={e=>{if(!pointer.current)return;const dx=e.clientX-pointer.current.x,dy=e.clientY-pointer.current.y;pointer.current={x:e.clientX,y:e.clientY};setAngle(prev=>({x:Math.max(-1.1,Math.min(1.1,prev.x+dy*0.006)),y:prev.y+dx*0.006}));}}
      onPointerUp={()=>{pointer.current=null;setDragging(false);}} onPointerLeave={()=>{pointer.current=null;setDragging(false);}} onPointerCancel={()=>{pointer.current=null;setDragging(false);}}>
      {enabled ? <SceneError fallback={fallback}><Suspense fallback={fallback}>
        <Canvas dpr={[1,1.5]} gl={{alpha:true,antialias:true,powerPreference:'low-power'}} camera={{position:[0,0,6.8],fov:42}}>
          <Scene suppliers={suppliers} selected={selected} onSelect={setSelected} pause={dragging} angle={angle}/>
        </Canvas>
      </Suspense></SceneError> : fallback}
      <div className="scene-hint"><MoveUpRight size={13}/> Drag to inspect • Select a node</div>
    </div>
    <div className="network-footer">
      <div className="network-entity-icon"><Box size={19}/></div>
      <div className="network-selected"><span>CONNECTED SUPPLIER</span><strong>{active?.name || 'No supplier'}</strong><small>{active?.city || '—'} · {active?.lead_time_days ?? '—'} day lead time</small></div>
      <ArrowUpRight size={17} className="network-arrow"/>
    </div>
    <div className="network-nodes" aria-label="Choose supplier node">
      {suppliers.slice(0,3).map((s,i)=><button type="button" key={s.code} onClick={()=>setSelected(s.code)} className={active?.code===s.code?'active':''}>
        <span style={{backgroundColor:tint[i]}}/> {s.code.replace('SUP-','')}
      </button>)}
    </div>
  </div>;
}
