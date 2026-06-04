import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { Trash2, Plus, Zap } from 'lucide-react';

const COMP_CONFIG: Record<string, { w: number; h: number; inputs: Array<{ id: string; x: number; y: number }>; outputs: Array<{ id: string; x: number; y: number }> }> = {
  SWITCH: { w: 80, h: 40, inputs: [], outputs: [{ id: 'out', x: 80, y: 20 }] },
  BUTTON: { w: 80, h: 40, inputs: [], outputs: [{ id: 'out', x: 80, y: 20 }] },
  AND: { w: 80, h: 40, inputs: [{ id: 'in1', x: 0, y: 10 }, { id: 'in2', x: 0, y: 30 }], outputs: [{ id: 'out', x: 80, y: 20 }] },
  OR: { w: 80, h: 40, inputs: [{ id: 'in1', x: 0, y: 10 }, { id: 'in2', x: 0, y: 30 }], outputs: [{ id: 'out', x: 80, y: 20 }] },
  NOT: { w: 80, h: 40, inputs: [{ id: 'in1', x: 0, y: 20 }], outputs: [{ id: 'out', x: 80, y: 20 }] },
  BUFFER: { w: 80, h: 40, inputs: [{ id: 'in1', x: 0, y: 20 }], outputs: [{ id: 'out', x: 80, y: 20 }] },
  NAND: { w: 80, h: 40, inputs: [{ id: 'in1', x: 0, y: 10 }, { id: 'in2', x: 0, y: 30 }], outputs: [{ id: 'out', x: 80, y: 20 }] },
  NOR: { w: 80, h: 40, inputs: [{ id: 'in1', x: 0, y: 10 }, { id: 'in2', x: 0, y: 30 }], outputs: [{ id: 'out', x: 80, y: 20 }] },
  XOR: { w: 80, h: 40, inputs: [{ id: 'in1', x: 0, y: 10 }, { id: 'in2', x: 0, y: 30 }], outputs: [{ id: 'out', x: 80, y: 20 }] },
  XNOR: { w: 80, h: 40, inputs: [{ id: 'in1', x: 0, y: 10 }, { id: 'in2', x: 0, y: 30 }], outputs: [{ id: 'out', x: 80, y: 20 }] },
  LAMP: { w: 100, h: 100, inputs: [{ id: 'in1', x: 0, y: 50 }], outputs: [] }
};

const PALETTE = {
  bg: '#1e1e1e',
  panel: '#252526',
  wireInactive: '#666666',
  wireActive: '#00ff66',
  nodeFalse: '#ff4444',
  nodeTrue: '#00ff66'
};

interface Component {
  id: string;
  type: string;
  x: number;
  y: number;
  fixed?: boolean;
  state?: boolean;
}

interface Connection {
  id: string;
  sourceComp: string;
  sourceNode: string;
  targetComp: string;
  targetNode: string;
}

interface Transform {
  x: number;
  y: number;
  scale: number;
}

interface WiringState {
  compId: string;
  nodeId: string;
  isOutput: boolean;
  startX: number;
  startY: number;
  currentX: number;
  currentY: number;
}

interface DragState {
  id: string;
  offsetX: number;
  offsetY: number;
}

interface CanvasPos {
  x: number;
  y: number;
}

const generateId = () => Math.random().toString(36).substr(2, 9);

export default function LogicLab() {
  const [components, setComponents] = useState<Component[]>([
    { id: 'lamp-main', type: 'LAMP', x: 800, y: 300, fixed: true }
  ]);
  const [connections, setConnections] = useState<Connection[]>([]);
  const [transform, setTransform] = useState<Transform>({ x: 0, y: 0, scale: 1 });
  
  const [wiringState, setWiringState] = useState<WiringState | null>(null);
  const [dragState, setDragState] = useState<DragState | null>(null);
  const [panning, setPanning] = useState(false);
  const [showWelcome, setShowWelcome] = useState(true);
  
  const containerRef = useRef<HTMLDivElement>(null);
  const [nodeValues, setNodeValues] = useState<Record<string, boolean>>({});

  // Logic Evaluation Engine
  useEffect(() => {
    let vals: Record<string, boolean> = {};
    components.forEach(c => {
      if (c.type === 'SWITCH' || c.type === 'BUTTON') vals[`${c.id}-out`] = c.state || false;
    });

    let changed = true;
    let iters = 0;
    while (changed && iters < 100) {
      changed = false;
      let nextVals: Record<string, boolean> = { ...vals };
      
      connections.forEach(conn => {
        let srcVal = nextVals[`${conn.sourceComp}-${conn.sourceNode}`] || false;
        let tgtKey = `${conn.targetComp}-${conn.targetNode}`;
        if (nextVals[tgtKey] !== srcVal) {
          nextVals[tgtKey] = srcVal;
          changed = true;
        }
      });

      components.forEach(c => {
        if (!['SWITCH', 'BUTTON'].includes(c.type)) {
          let in1 = nextVals[`${c.id}-in1`] || false;
          let in2 = nextVals[`${c.id}-in2`] || false;
          let out = false;
          switch (c.type) {
            case 'AND': out = in1 && in2; break;
            case 'OR': out = in1 || in2; break;
            case 'NOT': out = !in1; break;
            case 'BUFFER': out = in1; break;
            case 'NAND': out = !(in1 && in2); break;
            case 'NOR': out = !(in1 || in2); break;
            case 'XOR': out = in1 !== in2; break;
            case 'XNOR': out = in1 === in2; break;
          }
          if (c.type !== 'LAMP') {
            if (nextVals[`${c.id}-out`] !== out) {
              nextVals[`${c.id}-out`] = out;
              changed = true;
            }
          }
        }
      });
      vals = nextVals;
      iters++;
    }
    setNodeValues(vals);
  }, [components, connections]);

  // Coordinate transforms
  const screenToCanvas = (sx: number, sy: number): CanvasPos => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return {
      x: (sx - rect.left - transform.x) / transform.scale,
      y: (sy - rect.top - transform.y) / transform.scale
    };
  };

  // Interactions
  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const zoomSensitivity = 0.001;
      const zoomDelta = Math.exp(-e.deltaY * zoomSensitivity);
      const newScale = Math.min(Math.max(transform.scale * zoomDelta, 0.2), 3);
      
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return;
      const mouseX = e.clientX - rect.left;
      const mouseY = e.clientY - rect.top;
      
      const newX = mouseX - (mouseX - transform.x) * (newScale / transform.scale);
      const newY = mouseY - (mouseY - transform.y) * (newScale / transform.scale);
      
      setTransform({ x: newX, y: newY, scale: newScale });
    } else {
      setTransform(t => ({ ...t, x: t.x - e.deltaX, y: t.y - e.deltaY }));
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button === 1 || e.button === 2 || (e.button === 0 && e.altKey)) {
      setPanning(true);
      return;
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (panning) {
      setTransform(t => ({ ...t, x: t.x + e.movementX, y: t.y + e.movementY }));
      return;
    }
    
    const canvasPos = screenToCanvas(e.clientX, e.clientY);
    
    if (dragState) {
      setComponents(prev => prev.map(c => 
        c.id === dragState.id ? { ...c, x: canvasPos.x - dragState.offsetX, y: canvasPos.y - dragState.offsetY } : c
      ));
    }
    
    if (wiringState) {
      setWiringState(prev => prev ? { ...prev, currentX: canvasPos.x, currentY: canvasPos.y } : null);
    }
  };

  const handlePointerUp = () => {
    setPanning(false);
    setDragState(null);
    setWiringState(null);
  };

  // Component Actions
  const addComponent = (type: string) => {
    const cx = (-transform.x + window.innerWidth / 2) / transform.scale;
    const cy = (-transform.y + window.innerHeight / 2) / transform.scale;
    setComponents([...components, { id: generateId(), type, x: cx - 40, y: cy - 20, state: false }]);
  };

  const deleteComponent = (id: string) => {
    setComponents(prev => prev.filter(c => c.id !== id || c.fixed));
    setConnections(prev => prev.filter(c => c.sourceComp !== id && c.targetComp !== id));
  };

  const handleCompPointerDown = (e: React.PointerEvent<HTMLDivElement>, comp: Component) => {
    if (e.button !== 0 || comp.fixed) return;
    e.stopPropagation();
    const pos = screenToCanvas(e.clientX, e.clientY);
    setDragState({ id: comp.id, offsetX: pos.x - comp.x, offsetY: pos.y - comp.y });
  };

  const toggleSwitch = (id: string) => {
    setComponents(prev => prev.map(c => c.id === id ? { ...c, state: !c.state } : c));
  };

  const pressButton = (id: string) => {
    setComponents(prev => prev.map(c => c.id === id ? { ...c, state: true } : c));
    setTimeout(() => {
      setComponents(prev => prev.map(c => c.id === id ? { ...c, state: false } : c));
    }, 500);
  };

  // Node Actions
  const startWire = (e: React.PointerEvent<HTMLDivElement>, comp: Component, nodeDef: any, isOutput: boolean) => {
    e.stopPropagation();
    const nx = comp.x + nodeDef.x;
    const ny = comp.y + nodeDef.y;
    setWiringState({
      compId: comp.id,
      nodeId: nodeDef.id,
      isOutput,
      startX: nx,
      startY: ny,
      currentX: nx,
      currentY: ny
    });
  };

  const finishWire = (e: React.PointerEvent<HTMLDivElement>, comp: Component, nodeDef: any, isOutput: boolean) => {
    e.stopPropagation();
    if (!wiringState) return;
    
    const isStartOut = wiringState.isOutput;
    const isEndOut = isOutput;
    
    if (isStartOut === isEndOut) return; // Cannot connect input to input or out to out
    
    const source = isStartOut ? { comp: wiringState.compId, node: wiringState.nodeId } : { comp: comp.id, node: nodeDef.id };
    const target = isStartOut ? { comp: comp.id, node: nodeDef.id } : { comp: wiringState.compId, node: wiringState.nodeId };
    
    setConnections(prev => {
      const filtered = prev.filter(c => !(c.targetComp === target.comp && c.targetNode === target.node));
      return [...filtered, { id: generateId(), sourceComp: source.comp, sourceNode: source.node, targetComp: target.comp, targetNode: target.node }];
    });
    setWiringState(null);
  };

  const removeNodeWires = (e: React.MouseEvent<HTMLDivElement>, compId: string, nodeId: string) => {
    e.preventDefault();
    e.stopPropagation();
    setConnections(prev => prev.filter(c => !(
      (c.sourceComp === compId && c.sourceNode === nodeId) ||
      (c.targetComp === compId && c.targetNode === nodeId)
    )));
  };

  // Rendering Helpers
  const renderWire = (startX: number, startY: number, endX: number, endY: number, isActive: boolean, key: string) => {
    const dx = Math.abs(endX - startX) * 0.5;
    const path = `M ${startX} ${startY} C ${startX + Math.max(dx, 30)} ${startY}, ${endX - Math.max(dx, 30)} ${endY}, ${endX} ${endY}`;
    return (
      <path
        key={key}
        d={path}
        fill="none"
        stroke={isActive ? PALETTE.wireActive : PALETTE.wireInactive}
        strokeWidth="3"
        strokeLinecap="round"
        className="transition-colors duration-100"
      />
    );
  };

  return (
    <div className="w-full h-screen overflow-hidden text-white flex flex-col font-sans" style={{ backgroundColor: PALETTE.bg }}>
      {/* Welcome Modal */}
      {showWelcome && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50">
          <div className="bg-gray-800 border-2 border-emerald-500 rounded-lg p-8 max-w-md text-center shadow-2xl">
            <div className="text-emerald-400 font-bold text-xl mb-4 flex items-center justify-center gap-2">
              <Zap size={24} /> LOGIC LAB
            </div>
            <p className="text-gray-200 text-lg mb-6 whitespace-pre-line">
              Interaktivna demonstracija logičkih operatora.
              <br/>
              <br/>
              Vladimir Crnjanski 3IT
            </p>
            <button
              onClick={() => setShowWelcome(false)}
              className="px-6 py-2 bg-emerald-600 hover:bg-emerald-500 rounded font-bold transition-colors"
            >
              OK
            </button>
          </div>
        </div>
      )}
      
      {/* Top Toolbar */}
      <div className="flex-none p-3 shadow-md z-10 flex gap-4 items-center border-b border-gray-700" style={{ backgroundColor: PALETTE.panel }}>
        <div className="flex items-center gap-2 mr-4 text-emerald-400 font-bold tracking-widest">
          <Zap size={20} /> LOGIC LAB
        </div>
        
        <div className="flex gap-2 border-r border-gray-600 pr-4">
          <button onClick={() => addComponent('SWITCH')} className="px-3 py-1.5 text-xs bg-gray-700 hover:bg-gray-600 rounded flex items-center gap-1"><Plus size={14}/> Switch</button>
          <button onClick={() => addComponent('BUTTON')} className="px-3 py-1.5 text-xs bg-gray-700 hover:bg-gray-600 rounded flex items-center gap-1"><Plus size={14}/> Button</button>
        </div>
        
        <div className="flex gap-2 flex-wrap">
          {['AND', 'OR', 'NOT', 'BUFFER', 'NAND', 'NOR', 'XOR', 'XNOR'].map(gate => (
            <button key={gate} onClick={() => addComponent(gate)} className="px-3 py-1.5 text-xs border border-gray-600 hover:bg-gray-700 rounded flex items-center gap-1">
              <Plus size={14}/> {gate}
            </button>
          ))}
        </div>
        
        <div className="ml-auto text-xs text-gray-400 flex flex-col items-end gap-1">
          <span>Scroll/Pinch: Zoom</span>
          <span>Middle-Click/Alt+Drag: Pan</span>
          <span>Right-Click Node: Remove Wire</span>
        </div>
      </div>

      {/* Canvas */}
      <div 
        ref={containerRef}
        className="flex-1 relative outline-none"
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onContextMenu={e => e.preventDefault()}
        style={{ cursor: panning ? 'grabbing' : 'crosshair', touchAction: 'none' }}
      >
        <div style={{ transform: `translate(${transform.x}px, ${transform.y}px) scale(${transform.scale})`, transformOrigin: '0 0', position: 'absolute', inset: 0 }}>
          
          {/* Wires SVG Layer */}
          <svg className="absolute inset-0 w-full h-full overflow-visible pointer-events-none">
            {connections.map(conn => {
              const srcComp = components.find(c => c.id === conn.sourceComp);
              const tgtComp = components.find(c => c.id === conn.targetComp);
              if (!srcComp || !tgtComp) return null;
              
              const srcDef = COMP_CONFIG[srcComp.type].outputs.find((n: { id: string; x: number; y: number }) => n.id === conn.sourceNode);
              const tgtDef = COMP_CONFIG[tgtComp.type].inputs.find((n: { id: string; x: number; y: number }) => n.id === conn.targetNode);
              
              const isActive = nodeValues[`${conn.sourceComp}-${conn.sourceNode}`] || false;
              
              return renderWire(
                srcComp.x + (srcDef?.x || 0), srcComp.y + (srcDef?.y || 0),
                tgtComp.x + (tgtDef?.x || 0), tgtComp.y + (tgtDef?.y || 0),
                isActive, conn.id
              );
            })}
            
            {wiringState && renderWire(
              wiringState.startX, wiringState.startY,
              wiringState.currentX, wiringState.currentY,
              false, 'drawing-wire'
            )}
          </svg>

          {/* Components Layer */}
          {components.map(comp => {
            const config = COMP_CONFIG[comp.type];
            const isLamp = comp.type === 'LAMP';
            const lampActive = isLamp && (nodeValues[`${comp.id}-in1`] || false);
            
            return (
              <div 
                key={comp.id}
                className={`absolute select-none group ${isLamp ? '' : 'shadow-lg border border-gray-600 hover:border-gray-400'} rounded-lg flex items-center justify-center text-xs font-mono font-bold transition-shadow`}
                style={{ 
                  left: comp.x, top: comp.y, width: config.w, height: config.h,
                  backgroundColor: isLamp ? 'transparent' : PALETTE.panel,
                  cursor: isLamp ? 'default' : (dragState?.id === comp.id ? 'grabbing' : 'grab')
                }}
                onPointerDown={e => handleCompPointerDown(e, comp)}
              >
                {!isLamp && (
                  <div className="absolute -top-6 right-0 opacity-0 group-hover:opacity-100 transition-opacity flex gap-1">
                    <button onClick={() => deleteComponent(comp.id)} className="p-1 bg-red-900/80 text-white rounded hover:bg-red-700 pointer-events-auto"><Trash2 size={12} /></button>
                  </div>
                )}

                {/* Specific Component UI */}
                {comp.type === 'SWITCH' && (
                  <div className="w-full h-full flex items-center justify-center p-2" onClick={() => toggleSwitch(comp.id)}>
                    <div className={`w-full h-4 rounded-full p-0.5 transition-colors cursor-pointer ${comp.state ? 'bg-emerald-500' : 'bg-gray-700'}`}>
                      <div className={`w-3 h-3 bg-white rounded-full shadow transition-transform ${comp.state ? 'translate-x-10' : 'translate-x-0'}`} />
                    </div>
                  </div>
                )}
                
                {comp.type === 'BUTTON' && (
                  <div className="w-full h-full flex items-center justify-center" onPointerDown={() => pressButton(comp.id)}>
                    <div className={`w-10 h-6 rounded cursor-pointer border border-gray-500 transition-colors ${comp.state ? 'bg-red-500' : 'bg-red-900'}`} />
                  </div>
                )}

                {isLamp && (
                  <div className="flex flex-col items-center gap-2">
                    <div className={`w-20 h-20 rounded-full border-4 transition-all duration-200 ${lampActive ? 'bg-yellow-400 border-yellow-200 shadow-[0_0_30px_rgba(250,204,21,0.6)]' : 'bg-gray-800 border-gray-600'}`} />
                    <span className="text-gray-400">OUTPUT</span>
                  </div>
                )}

                {!['SWITCH', 'BUTTON', 'LAMP'].includes(comp.type) && (
                  <span className="pointer-events-none">{comp.type}</span>
                )}

                {/* Input Nodes */}
                {config.inputs.map((node: { id: string; x: number; y: number }) => {
                  const val = nodeValues[`${comp.id}-${node.id}`] || false;
                  return (
                    <div 
                      key={`in-${node.id}`}
                      className="absolute w-4 h-4 rounded-full border-2 border-gray-800 -translate-x-1/2 -translate-y-1/2 cursor-crosshair hover:scale-125 transition-transform"
                      style={{ left: node.x, top: node.y, backgroundColor: val ? PALETTE.nodeTrue : PALETTE.nodeFalse }}
                      onPointerDown={e => startWire(e, comp, node, false)}
                      onPointerUp={e => finishWire(e, comp, node, false)}
                      onContextMenu={e => removeNodeWires(e, comp.id, node.id)}
                      title={`Input: ${val ? 'TRUE' : 'FALSE'}`}
                    />
                  );
                })}
                
                {/* Output Nodes */}
                {config.outputs.map((node: { id: string; x: number; y: number }) => {
                  const val = nodeValues[`${comp.id}-${node.id}`] || false;
                  return (
                    <div 
                      key={`out-${node.id}`}
                      className="absolute w-4 h-4 rounded-full border-2 border-gray-800 -translate-x-1/2 -translate-y-1/2 cursor-crosshair hover:scale-125 transition-transform"
                      style={{ left: node.x, top: node.y, backgroundColor: val ? PALETTE.nodeTrue : PALETTE.nodeFalse }}
                      onPointerDown={e => startWire(e, comp, node, true)}
                      onPointerUp={e => finishWire(e, comp, node, true)}
                      onContextMenu={e => removeNodeWires(e, comp.id, node.id)}
                      title={`Output: ${val ? 'TRUE' : 'FALSE'}`}
                    />
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
