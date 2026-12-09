import React, { useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls, RoundedBox } from "@react-three/drei";
import * as THREE from "three";

// Strictly pinned to Askane 5-color palette: #161616, #FF5D22, #9A9896, #F3F1EE, #FFFFFF
const ASKANE = {
  ink: "#161616",
  accent: "#FF5D22",
  muted: "#9A9896",
  armor: "#F3F1EE",
  white: "#FFFFFF",
};

const EXPRESSION_CONFIG = {
  ecstatic: { optic: ASKANE.accent, core: ASKANE.accent, eyeScaleY: 1.15, tilt: 0.08, bobAmp: 0.1, bobSpeed: 3.1 },
  excited: { optic: ASKANE.accent, core: ASKANE.accent, eyeScaleY: 1.15, tilt: 0.08, bobAmp: 0.1, bobSpeed: 3.1 },
  happy: { optic: ASKANE.white, core: ASKANE.accent, eyeScaleY: 1.0, tilt: 0.03, bobAmp: 0.07, bobSpeed: 2.2 },
  neutral: { optic: ASKANE.armor, core: ASKANE.armor, eyeScaleY: 0.9, tilt: 0.0, bobAmp: 0.05, bobSpeed: 1.8 },
  hungry: { optic: ASKANE.accent, core: ASKANE.accent, eyeScaleY: 1.2, tilt: -0.06, bobAmp: 0.04, bobSpeed: 2.6 },
  sleepy: { optic: ASKANE.muted, core: ASKANE.muted, eyeScaleY: 0.25, tilt: -0.1, bobAmp: 0.03, bobSpeed: 1.1 },
  tired: { optic: ASKANE.muted, core: ASKANE.muted, eyeScaleY: 0.35, tilt: -0.08, bobAmp: 0.03, bobSpeed: 1.2 },
  sad: { optic: ASKANE.muted, core: ASKANE.muted, eyeScaleY: 0.65, tilt: -0.12, bobAmp: 0.03, bobSpeed: 1.3 },
  critical: { optic: ASKANE.accent, core: ASKANE.accent, eyeScaleY: 0.5, tilt: 0.06, bobAmp: 0.025, bobSpeed: 6.5 },
};

function DriftParticles() {
  const count = 48;
  const pointsRef = useRef();

  const { positions, speeds } = useMemo(() => {
    const pos = new Float32Array(count * 3);
    const spd = new Float32Array(count);
    for (let i = 0; i < count; i += 1) {
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.5;
      const radius = 0.65 + Math.random() * 1.15;
      pos[i * 3] = Math.cos(angle) * radius;
      pos[i * 3 + 1] = -1.2 + Math.random() * 2.8;
      pos[i * 3 + 2] = Math.sin(angle) * radius;
      spd[i] = 0.35 + Math.random() * 0.55;
    }
    return { positions: pos, speeds: spd };
  }, []);

  useFrame((_, delta) => {
    if (!pointsRef.current) return;
    const attr = pointsRef.current.geometry.attributes.position;
    for (let i = 0; i < count; i += 1) {
      let y = attr.getY(i) + delta * speeds[i];
      if (y > 1.75) y = -1.25;
      attr.setY(i, y);
    }
    attr.needsUpdate = true;
  });

  return (
    <points ref={pointsRef}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" count={count} array={positions} itemSize={3} />
      </bufferGeometry>
      <pointsMaterial size={0.045} color={ASKANE.accent} transparent opacity={0.8} sizeAttenuation />
    </points>
  );
}

function HolographicPedestal({ reaction }) {
  const outerRingRef = useRef();
  const innerRingRef = useRef();
  const chargeRingRef = useRef();
  const chargeProgress = useRef(0);

  useEffect(() => {
    if (reaction?.kind === "charge") {
      chargeProgress.current = 1;
    }
  }, [reaction]);

  useFrame((_, delta) => {
    if (outerRingRef.current) outerRingRef.current.rotation.z += delta * 0.55;
    if (innerRingRef.current) innerRingRef.current.rotation.z -= delta * 0.85;
    if (chargeRingRef.current) {
      if (chargeProgress.current > 0) {
        chargeProgress.current = Math.max(0, chargeProgress.current - delta * 0.7);
        const p = 1 - chargeProgress.current;
        chargeRingRef.current.visible = true;
        chargeRingRef.current.position.y = -1.1 + p * 2.4;
        chargeRingRef.current.material.opacity = chargeProgress.current * 0.9;
      } else {
        chargeRingRef.current.visible = false;
      }
    }
  });

  return (
    <group position={[0, -1.18, 0]}>
      {/* Dark Metallic Pedestal Tiers */}
      <mesh receiveShadow position={[0, 0, 0]}>
        <cylinderGeometry args={[1.25, 1.4, 0.14, 48]} />
        <meshStandardMaterial color={ASKANE.ink} metalness={0.75} roughness={0.3} />
      </mesh>
      <mesh receiveShadow position={[0, 0.09, 0]}>
        <cylinderGeometry args={[0.96, 1.06, 0.08, 48]} />
        <meshStandardMaterial color={ASKANE.ink} metalness={0.65} roughness={0.25} />
      </mesh>

      {/* Counter-Rotating Askane Rings */}
      <mesh ref={outerRingRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.14, 0]}>
        <torusGeometry args={[1.12, 0.02, 16, 64]} />
        <meshStandardMaterial color={ASKANE.accent} emissive={ASKANE.accent} emissiveIntensity={1.2} />
      </mesh>
      <mesh ref={innerRingRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.145, 0]}>
        <torusGeometry args={[0.82, 0.014, 16, 64]} />
        <meshStandardMaterial color={ASKANE.armor} emissive={ASKANE.armor} emissiveIntensity={0.65} />
      </mesh>

      {/* Translucent Projection Column */}
      <mesh position={[0, 0.85, 0]}>
        <cylinderGeometry args={[0.82, 0.92, 1.5, 32, 1, true]} />
        <meshBasicMaterial color={ASKANE.accent} transparent opacity={0.055} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>

      {/* Rising Charge Pulse Ring */}
      <mesh ref={chargeRingRef} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
        <torusGeometry args={[0.78, 0.03, 16, 48]} />
        <meshStandardMaterial color={ASKANE.accent} emissive={ASKANE.accent} emissiveIntensity={1.6} transparent />
      </mesh>
    </group>
  );
}

function OrbitingFeedSpheres({ active }) {
  const groupRef = useRef();
  useFrame((state) => {
    if (groupRef.current) {
      groupRef.current.rotation.y = state.clock.elapsedTime * 3.4;
    }
  });
  if (!active) return null;
  return (
    <group ref={groupRef} position={[0, 0.2, 0]}>
      {[0, 1, 2, 3].map((idx) => {
        const a = (idx / 4) * Math.PI * 2;
        return (
          <mesh key={idx} position={[Math.cos(a) * 0.95, Math.sin(a * 2) * 0.25, Math.sin(a) * 0.95]}>
            <sphereGeometry args={[0.07, 16, 16]} />
            <meshStandardMaterial color={ASKANE.accent} emissive={ASKANE.accent} emissiveIntensity={1.6} />
          </mesh>
        );
      })}
    </group>
  );
}

function CameraRig({ focusFace, controlsRef, compact }) {
  const { camera } = useThree();
  const prevFocus = useRef(false);

  const defaultPos = useMemo(
    () => new THREE.Vector3(0, compact ? 0.68 : 0.72, compact ? 3.5 : 3.95),
    [compact]
  );
  const defaultTarget = useMemo(() => new THREE.Vector3(0, 0.08, 0), []);
  const facePos = useMemo(() => new THREE.Vector3(0, 0.72, 1.85), []);
  const faceTarget = useMemo(() => new THREE.Vector3(0, 0.62, 0), []);

  useFrame((_, delta) => {
    const controls = controlsRef.current;
    if (focusFace) {
      camera.position.lerp(facePos, Math.min(1, delta * 4.5));
      if (controls) {
        controls.target.lerp(faceTarget, Math.min(1, delta * 4.5));
        controls.update();
      }
    } else if (prevFocus.current && !focusFace) {
      camera.position.lerp(defaultPos, Math.min(1, delta * 4));
      if (controls) {
        controls.target.lerp(defaultTarget, Math.min(1, delta * 4));
        controls.update();
      }
    }
    if (camera.position.distanceTo(defaultPos) < 0.05 && !focusFace) {
      prevFocus.current = false;
    }
    if (focusFace) {
      prevFocus.current = true;
    }
  });

  return null;
}

function Volt7Robot({ expression, reaction, pointerNorm, onHitPart }) {
  const rootRef = useRef();
  const headRef = useRef();
  const leftEyeRef = useRef();
  const rightEyeRef = useRef();
  const coreRef = useRef();
  const leftArmRef = useRef();
  const rightArmRef = useRef();
  const leftLegRef = useRef();
  const rightLegRef = useRef();
  const blinkTimer = useRef(0);
  const actionTimer = useRef(0);
  const activeReaction = useRef(null);

  const cfg = EXPRESSION_CONFIG[expression] || EXPRESSION_CONFIG.happy;

  useEffect(() => {
    if (reaction && reaction.id) {
      activeReaction.current = reaction.kind;
      actionTimer.current = 1.6;
    }
  }, [reaction]);

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;

    if (actionTimer.current > 0) {
      actionTimer.current = Math.max(0, actionTimer.current - delta);
    } else {
      activeReaction.current = null;
    }

    const rKind = activeReaction.current;
    const actNorm = actionTimer.current / 1.6;

    // Idle hover + Charge levitation + Feed bounce + Play 360 spin
    if (rootRef.current) {
      let yOffset = Math.sin(t * cfg.bobSpeed) * cfg.bobAmp;
      if (rKind === "charge") yOffset += Math.sin(actNorm * Math.PI) * 0.36;
      if (rKind === "feed") yOffset += Math.abs(Math.sin(actNorm * Math.PI * 3)) * 0.22;
      if (rKind === "pet" || rKind === "boop") yOffset += Math.sin(actNorm * Math.PI * 2) * 0.12;
      rootRef.current.position.y = yOffset;

      if (rKind === "play") {
        rootRef.current.rotation.y = (1 - actNorm) * Math.PI * 2;
      } else {
        rootRef.current.rotation.y = THREE.MathUtils.lerp(
          rootRef.current.rotation.y,
          (pointerNorm?.x || 0) * 0.22,
          delta * 4
        );
      }
    }

    // Head look-around + cursor tracking + expression tilt
    if (headRef.current) {
      const lookY = (pointerNorm?.x || 0) * 0.26 + Math.sin(t * 0.9) * 0.06;
      const lookX = -(pointerNorm?.y || 0) * 0.16;
      const reactTilt = rKind === "boop" ? Math.sin(actNorm * Math.PI * 4) * 0.2 : 0;
      headRef.current.rotation.y = THREE.MathUtils.lerp(headRef.current.rotation.y, lookY, delta * 6);
      headRef.current.rotation.x = THREE.MathUtils.lerp(headRef.current.rotation.x, lookX, delta * 6);
      headRef.current.rotation.z = THREE.MathUtils.lerp(headRef.current.rotation.z, cfg.tilt + reactTilt, delta * 5);
    }

    // Periodic blinking + eye tracking
    blinkTimer.current += delta;
    const isBlinking =
      expression !== "sleepy" &&
      blinkTimer.current % 3.8 > 3.64;

    const targetScaleY = isBlinking ? 0.1 : cfg.eyeScaleY;
    [leftEyeRef.current, rightEyeRef.current].forEach((eye, idx) => {
      if (!eye) return;
      eye.scale.y = THREE.MathUtils.lerp(eye.scale.y, targetScaleY, delta * 18);
      const baseX = idx === 0 ? -0.17 : 0.17;
      eye.position.x = THREE.MathUtils.lerp(eye.position.x, baseX + (pointerNorm?.x || 0) * 0.045, delta * 10);
      eye.position.y = THREE.MathUtils.lerp(eye.position.y, 0.03 + (pointerNorm?.y || 0) * 0.03, delta * 10);
    });

    // Core LED pulse
    if (coreRef.current) {
      const pulse = 0.9 + Math.sin(t * 3.5) * 0.14;
      coreRef.current.scale.setScalar(pulse);
    }

    // Articulated Arms & Legs wave
    const wave = rKind === "play" || rKind === "tickle" ? Math.sin(t * 14) * 0.65 : Math.sin(t * 2) * 0.08;
    if (leftArmRef.current) leftArmRef.current.rotation.z = 0.18 + wave;
    if (rightArmRef.current) rightArmRef.current.rotation.z = -0.18 - wave;
    if (leftLegRef.current) leftLegRef.current.rotation.x = rKind === "play" ? Math.sin(t * 12) * 0.25 : Math.sin(t * 2) * 0.05;
    if (rightLegRef.current) rightLegRef.current.rotation.x = rKind === "play" ? -Math.sin(t * 12) * 0.25 : -Math.sin(t * 2) * 0.05;
  });

  const showFeedSpheres = activeReaction.current === "feed" && actionTimer.current > 0;

  return (
    <group ref={rootRef} position={[0, 0, 0]}>
      <OrbitingFeedSpheres active={showFeedSpheres} />

      {/* HEAD */}
      <group
        ref={headRef}
        position={[0, 0.62, 0]}
        onClick={(e) => {
          e.stopPropagation();
          onHitPart?.("pet");
        }}
      >
        {/* Helmet Shell */}
        <RoundedBox args={[0.92, 0.68, 0.72]} radius={0.18} smoothness={4} castShadow>
          <meshStandardMaterial color={ASKANE.armor} metalness={0.5} roughness={0.24} />
        </RoundedBox>

        {/* Glossy Dark Visor */}
        <RoundedBox args={[0.74, 0.44, 0.08]} radius={0.1} smoothness={4} position={[0, 0.01, 0.34]}>
          <meshStandardMaterial color={ASKANE.ink} metalness={0.45} roughness={0.12} />
        </RoundedBox>

        {/* Animated Eyes */}
        <mesh ref={leftEyeRef} position={[-0.17, 0.03, 0.39]}>
          <sphereGeometry args={[0.075, 20, 20]} />
          <meshStandardMaterial color={cfg.optic} emissive={cfg.optic} emissiveIntensity={1.5} />
        </mesh>
        <mesh ref={rightEyeRef} position={[0.17, 0.03, 0.39]}>
          <sphereGeometry args={[0.075, 20, 20]} />
          <meshStandardMaterial color={cfg.optic} emissive={cfg.optic} emissiveIntensity={1.5} />
        </mesh>

        {/* Mouth Bar */}
        <RoundedBox args={[0.24, 0.035, 0.03]} radius={0.015} position={[0, -0.11, 0.39]}>
          <meshStandardMaterial color={cfg.optic} emissive={cfg.optic} emissiveIntensity={1.2} />
        </RoundedBox>

        {/* Ear Pods */}
        <mesh position={[-0.5, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.11, 0.11, 0.1, 24]} />
          <meshStandardMaterial color={ASKANE.ink} metalness={0.6} roughness={0.3} />
        </mesh>
        <mesh position={[0.5, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.11, 0.11, 0.1, 24]} />
          <meshStandardMaterial color={ASKANE.ink} metalness={0.6} roughness={0.3} />
        </mesh>

        {/* Interactive Antenna */}
        <group
          position={[0, 0.48, 0]}
          onClick={(e) => {
            e.stopPropagation();
            onHitPart?.("boop");
          }}
        >
          <mesh position={[0, -0.06, 0]}>
            <cylinderGeometry args={[0.025, 0.035, 0.24, 16]} />
            <meshStandardMaterial color={ASKANE.muted} metalness={0.7} roughness={0.25} />
          </mesh>
          <mesh position={[0, 0.1, 0]}>
            <sphereGeometry args={[0.08, 20, 20]} />
            <meshStandardMaterial color={ASKANE.accent} emissive={ASKANE.accent} emissiveIntensity={1.8} />
          </mesh>
        </group>
      </group>

      {/* Neck Joint */}
      <mesh position={[0, 0.22, 0]}>
        <cylinderGeometry args={[0.14, 0.16, 0.12, 20]} />
        <meshStandardMaterial color={ASKANE.ink} metalness={0.6} roughness={0.35} />
      </mesh>

      {/* TORSO & CHEST CORE */}
      <group
        position={[0, -0.1, 0]}
        onClick={(e) => {
          e.stopPropagation();
          onHitPart?.("tickle");
        }}
      >
        <RoundedBox args={[0.72, 0.62, 0.5]} radius={0.14} smoothness={4} castShadow>
          <meshStandardMaterial color={ASKANE.armor} metalness={0.5} roughness={0.26} />
        </RoundedBox>

        {/* Chest Core Ring + Orb */}
        <mesh position={[0, 0.04, 0.25]}>
          <torusGeometry args={[0.14, 0.022, 16, 32]} />
          <meshStandardMaterial color={ASKANE.ink} metalness={0.7} roughness={0.25} />
        </mesh>
        <mesh ref={coreRef} position={[0, 0.04, 0.25]}>
          <sphereGeometry args={[0.1, 24, 24]} />
          <meshStandardMaterial color={cfg.core} emissive={cfg.core} emissiveIntensity={1.6} />
        </mesh>

        {/* Rear Mini-Thrusters */}
        <mesh position={[-0.18, -0.04, -0.3]} rotation={[0.35, 0, 0]}>
          <cylinderGeometry args={[0.07, 0.09, 0.2, 18]} />
          <meshStandardMaterial color={ASKANE.ink} metalness={0.7} roughness={0.3} />
        </mesh>
        <mesh position={[0.18, -0.04, -0.3]} rotation={[0.35, 0, 0]}>
          <cylinderGeometry args={[0.07, 0.09, 0.2, 18]} />
          <meshStandardMaterial color={ASKANE.ink} metalness={0.7} roughness={0.3} />
        </mesh>
      </group>

      {/* ARTICULATED ARMS */}
      <group ref={leftArmRef} position={[-0.46, 0.05, 0]}>
        <mesh>
          <sphereGeometry args={[0.09, 16, 16]} />
          <meshStandardMaterial color={ASKANE.ink} metalness={0.6} roughness={0.35} />
        </mesh>
        <mesh position={[-0.04, -0.22, 0]} castShadow>
          <capsuleGeometry args={[0.075, 0.24, 8, 16]} />
          <meshStandardMaterial color={ASKANE.armor} metalness={0.45} roughness={0.28} />
        </mesh>
        <mesh position={[-0.05, -0.42, 0]}>
          <sphereGeometry args={[0.085, 16, 16]} />
          <meshStandardMaterial color={ASKANE.ink} metalness={0.55} roughness={0.3} />
        </mesh>
      </group>

      <group ref={rightArmRef} position={[0.46, 0.05, 0]}>
        <mesh>
          <sphereGeometry args={[0.09, 16, 16]} />
          <meshStandardMaterial color={ASKANE.ink} metalness={0.6} roughness={0.35} />
        </mesh>
        <mesh position={[0.04, -0.22, 0]} castShadow>
          <capsuleGeometry args={[0.075, 0.24, 8, 16]} />
          <meshStandardMaterial color={ASKANE.armor} metalness={0.45} roughness={0.28} />
        </mesh>
        <mesh position={[0.05, -0.42, 0]}>
          <sphereGeometry args={[0.085, 16, 16]} />
          <meshStandardMaterial color={ASKANE.ink} metalness={0.55} roughness={0.3} />
        </mesh>
      </group>

      {/* ARTICULATED LEGS & HOVER BOOTS */}
      <group ref={leftLegRef} position={[-0.2, -0.48, 0]}>
        <mesh position={[0, -0.14, 0]} castShadow>
          <capsuleGeometry args={[0.085, 0.2, 8, 16]} />
          <meshStandardMaterial color={ASKANE.ink} metalness={0.6} roughness={0.35} />
        </mesh>
        <RoundedBox args={[0.2, 0.14, 0.3]} radius={0.05} position={[0, -0.34, 0.04]} castShadow>
          <meshStandardMaterial color={ASKANE.armor} metalness={0.5} roughness={0.24} />
        </RoundedBox>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.42, 0.04]}>
          <torusGeometry args={[0.09, 0.018, 12, 24]} />
          <meshStandardMaterial color={ASKANE.accent} emissive={ASKANE.accent} emissiveIntensity={1.5} />
        </mesh>
      </group>

      <group ref={rightLegRef} position={[0.2, -0.48, 0]}>
        <mesh position={[0, -0.14, 0]} castShadow>
          <capsuleGeometry args={[0.085, 0.2, 8, 16]} />
          <meshStandardMaterial color={ASKANE.ink} metalness={0.6} roughness={0.35} />
        </mesh>
        <RoundedBox args={[0.2, 0.14, 0.3]} radius={0.05} position={[0, -0.34, 0.04]} castShadow>
          <meshStandardMaterial color={ASKANE.armor} metalness={0.5} roughness={0.24} />
        </RoundedBox>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.42, 0.04]}>
          <torusGeometry args={[0.09, 0.018, 12, 24]} />
          <meshStandardMaterial color={ASKANE.accent} emissive={ASKANE.accent} emissiveIntensity={1.5} />
        </mesh>
      </group>
    </group>
  );
}

export default function RobotCanvas3D({
  expression = "happy",
  reaction = null,
  focusFace = false,
  pointerNorm = { x: 0, y: 0 },
  compact = false,
  onHitPart,
  onContextLost,
}) {
  const controlsRef = useRef();
  const unmountingRef = useRef(false);

  useEffect(() => {
    unmountingRef.current = false;
    return () => {
      unmountingRef.current = true;
    };
  }, []);

  return (
    <Canvas
      shadows
      dpr={[1, 1.5]}
      style={{ width: "100%", height: "100%", display: "block" }}
      camera={{ position: [0, compact ? 0.68 : 0.72, compact ? 3.5 : 3.95], fov: 42 }}
      onCreated={({ gl }) => {
        const canvasEl = gl.domElement;
        canvasEl.addEventListener("webglcontextlost", (e) => {
          e.preventDefault();
          if (!unmountingRef.current) {
            onContextLost?.();
          }
        });
      }}
    >
      <color attach="background" args={[ASKANE.ink]} />
      <hemisphereLight args={[ASKANE.white, ASKANE.ink, 0.9]} />
      <directionalLight
        position={[3.5, 5, 4]}
        intensity={1.5}
        color={ASKANE.white}
        castShadow
        shadow-mapSize-width={512}
        shadow-mapSize-height={512}
      />
      <pointLight position={[-2.2, 1.4, 2]} intensity={1.8} color={ASKANE.accent} />
      <pointLight position={[2.2, 1.2, -2]} intensity={1.1} color={ASKANE.armor} />

      <Volt7Robot
        expression={expression}
        reaction={reaction}
        pointerNorm={pointerNorm}
        onHitPart={onHitPart}
      />
      <HolographicPedestal reaction={reaction} />
      <DriftParticles />

      <CameraRig focusFace={focusFace} controlsRef={controlsRef} compact={compact} />
      <OrbitControls
        ref={controlsRef}
        enablePan={false}
        enableDamping
        dampingFactor={0.08}
        minDistance={1.5}
        maxDistance={6.2}
        minPolarAngle={Math.PI / 4}
        maxPolarAngle={Math.PI / 1.85}
      />
    </Canvas>
  );
}
