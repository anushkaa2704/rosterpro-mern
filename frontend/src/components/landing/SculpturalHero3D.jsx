import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';

export default function SculpturalHero3D({ mousePosition = { x: 0, y: 0 } }) {
  const mountRef = useRef(null);
  const mouseRef = useRef(mousePosition);

  // Keep mouse reference updated without triggering component re-mounts
  useEffect(() => {
    mouseRef.current = mousePosition;
  }, [mousePosition.x, mousePosition.y]);

  useEffect(() => {
    const currentMount = mountRef.current;
    if (!currentMount) return;

    // Scene & Camera
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(
      42,
      currentMount.clientWidth / currentMount.clientHeight,
      0.1,
      1000
    );
    camera.position.set(0, 0, 7.0);

    // Renderer
    const renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: true,
      powerPreference: 'high-performance'
    });
    renderer.setSize(currentMount.clientWidth, currentMount.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0; // Balanced exposure, no blown-out glare
    currentMount.appendChild(renderer.domElement);

    // Group for Sculptural Artwork - Centered so all loops are visible
    const sculptureGroup = new THREE.Group();
    sculptureGroup.position.set(0, 0.05, 0);
    scene.add(sculptureGroup);

    // 1. Primary Metallic Sculptural Loop (Torus Knot Geometry)
    // Deep obsidian-crimson metallic surface (refined, dark, non-fluorescent)
    const knotGeometry = new THREE.TorusKnotGeometry(2.2, 0.58, 360, 64, 2, 3);
    const knotMaterial = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0x240A12), // Deep luxury dark wine-burgundy metallic
      roughness: 0.22,                  // Satin-smooth automotive clearcoat
      metalness: 0.94,                  // High metallic reflectivity
      clearcoat: 0.65,                  // Subtle glass sheen
      clearcoatRoughness: 0.12,
      reflectivity: 0.9,
      ior: 2.0
    });
    const mainKnot = new THREE.Mesh(knotGeometry, knotMaterial);
    sculptureGroup.add(mainKnot);

    // 2. Secondary Orbiting Slender Metallic Ribbon (Subtle Accent Flow)
    const ribbonGeometry = new THREE.TorusKnotGeometry(2.85, 0.12, 280, 32, 3, 5);
    const ribbonMaterial = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0x8F142E), // Subdued crimson metallic accent
      roughness: 0.24,
      metalness: 0.95,
      clearcoat: 0.7,
      clearcoatRoughness: 0.12
    });
    const accentRibbon = new THREE.Mesh(ribbonGeometry, ribbonMaterial);
    accentRibbon.rotation.x = Math.PI / 4;
    sculptureGroup.add(accentRibbon);

    // CINEMATIC LIGHTING SETUP - Controlled, sophisticated rim highlights
    // Ambient Light - Dark ambient so shadows remain deep charcoal/dark burgundy
    const ambientLight = new THREE.AmbientLight(0x1A1A1D, 0.9);
    scene.add(ambientLight);

    // 1. Crimson Key Light (Top-Right specular rim)
    const crimsonKeyLight = new THREE.DirectionalLight(0xC3073F, 2.8);
    crimsonKeyLight.position.set(4.5, 3.5, 3.0);
    scene.add(crimsonKeyLight);

    // 2. Dark Magenta Fill Light (Left rim illumination)
    const magentaFillLight = new THREE.DirectionalLight(0x950740, 2.0);
    magentaFillLight.position.set(-5, 0.5, 2.5);
    scene.add(magentaFillLight);

    // 3. Bottom Subtle Rim Light (Illuminates bottom curves gently without bleaching)
    const bottomLight = new THREE.DirectionalLight(0x8F142E, 1.5);
    bottomLight.position.set(0, -3.5, 3.0);
    scene.add(bottomLight);

    // 4. Subtle Specular Highlight (Soft silver top reflection)
    const silverSpecularLight = new THREE.DirectionalLight(0xD4D4D8, 0.45);
    silverSpecularLight.position.set(0, 6, 4);
    scene.add(silverSpecularLight);

    // 5. Interactive Cursor Follower Point Light (Soft follower)
    const mouseLight = new THREE.PointLight(0xC3073F, 1.6, 8);
    mouseLight.position.set(0, 0, 4);
    scene.add(mouseLight);

    // Smooth Mouse-interactive Damping State
    let targetRotationX = 0;
    let targetRotationY = 0;

    // Animation Loop
    let animationFrameId;
    let clock = new THREE.Clock();

    const animate = () => {
      animationFrameId = requestAnimationFrame(animate);
      const elapsedTime = clock.getElapsedTime();

      // Continuous majestic slow rotation
      mainKnot.rotation.y = elapsedTime * 0.14;
      mainKnot.rotation.x = Math.sin(elapsedTime * 0.11) * 0.32 + 0.18;
      mainKnot.rotation.z = Math.cos(elapsedTime * 0.07) * 0.22;

      // Counter-rotating accent ribbon
      accentRibbon.rotation.y = -elapsedTime * 0.16;
      accentRibbon.rotation.x = Math.cos(elapsedTime * 0.13) * 0.35 + (Math.PI / 4);

      // Smooth mouse-follow parallax response from ref (no context recreation)
      const currentMouse = mouseRef.current || { x: 0, y: 0 };
      targetRotationX = (currentMouse.y || 0) * 0.35;
      targetRotationY = (currentMouse.x || 0) * 0.5;

      sculptureGroup.rotation.x += (targetRotationX - sculptureGroup.rotation.x) * 0.05;
      sculptureGroup.rotation.y += (targetRotationY - sculptureGroup.rotation.y) * 0.05;

      // Mouse light tracking
      mouseLight.position.x = (currentMouse.x || 0) * 3.5;
      mouseLight.position.y = -(currentMouse.y || 0) * 2.5;

      renderer.render(scene, camera);
    };

    animate();

    // Resize Handler
    const handleResize = () => {
      if (!currentMount) return;
      const width = currentMount.clientWidth;
      const height = currentMount.clientHeight;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
    };

    window.addEventListener('resize', handleResize);

    // Cleanup
    return () => {
      cancelAnimationFrame(animationFrameId);
      window.removeEventListener('resize', handleResize);
      if (currentMount && renderer.domElement) {
        currentMount.removeChild(renderer.domElement);
      }
      knotGeometry.dispose();
      knotMaterial.dispose();
      ribbonGeometry.dispose();
      ribbonMaterial.dispose();
      renderer.dispose();
    };
  }, []); // Run ONLY once on mount to avoid WebGL context loss

  return (
    <div
      ref={mountRef}
      className="w-full h-full absolute inset-0 pointer-events-none z-0 overflow-hidden"
      style={{ touchAction: 'none' }}
    />
  );
}

