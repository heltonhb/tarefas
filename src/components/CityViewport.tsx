import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  BuildingRiseEffect,
  createBuildingGroup,
  createCityEnvironmentGroup,
  createConstructionBurst,
  createEmptyPlotGroup,
  createStormCloudGroup,
  disposeObject3D,
  StormCloudController,
} from '../three/cityBuilders';
import { playPlotSelectSound } from '../three/soundEffects';
import { CityPlotTask } from '../types/tasks';

export interface CityViewportHandle {
  rotateBy: (deltaRadians: number) => void;
  zoomBy: (multiplier: number) => void;
  resetView: () => void;
  focusPlot: (plot: CityPlotTask) => void;
}

interface CityViewportProps {
  plots: CityPlotTask[];
  gridCols: number;
  gridRows: number;
  selectedTaskId: string | null;
  muted: boolean;
  onSelectPlot: (plot: CityPlotTask) => void;
}

interface HoverInfo {
  plot: CityPlotTask;
  x: number;
  y: number;
}

interface RisingBuildingAnim {
  group: THREE.Group;
  burst: BuildingRiseEffect;
  elapsed: number;
  duration: number;
}

// Pre-allocated math helpers for zero-GC animation loop
const _offsetVec = new THREE.Vector3();
const _spherical = new THREE.Spherical();
const _targetGoal = new THREE.Vector3();
const _desiredPos = new THREE.Vector3();

export const CityViewport = React.forwardRef<CityViewportHandle, CityViewportProps>(
  function CityViewport({ plots, gridCols, gridRows, selectedTaskId, muted, onSelectPlot }, ref) {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const [hoverInfo, setHoverInfo] = useState<HoverInfo | null>(null);
    const [contextLost, setContextLost] = useState(false);

    // Refs to keep WebGL scene alive across React updates
    const onSelectPlotRef = useRef(onSelectPlot);
    onSelectPlotRef.current = onSelectPlot;
    const mutedRef = useRef(muted);
    mutedRef.current = muted;
    const plotsRef = useRef<CityPlotTask[]>(plots);
    plotsRef.current = plots;

    const sceneApiRef = useRef<{
      scene: THREE.Scene;
      camera: THREE.OrthographicCamera;
      controls: OrbitControls;
      maxAnisotropy: number;
      cityRoot: THREE.Group;
      plotsMap: Map<string, CityPlotTask>;
      plotGroups: Map<string, THREE.Group>;
      stormClouds: StormCloudController[];
      risingAnims: RisingBuildingAnim[];
      selectionRing: THREE.Mesh;
      hoverRing: THREE.Mesh;
      frustumSize: number;
      camGoal: {
        active: boolean;
        target: THREE.Vector3;
        azimuth: number;
        polar: number;
        radius: number;
        zoom: number;
      };
    } | null>(null);

    const prevStatusMapRef = useRef<Map<string, boolean>>(new Map());

    useImperativeHandle(ref, () => ({
      rotateBy(deltaRadians: number) {
        const api = sceneApiRef.current;
        if (!api) return;
        _offsetVec.copy(api.camera.position).sub(api.controls.target);
        _spherical.setFromVector3(_offsetVec);
        if (!api.camGoal.active) {
          api.camGoal.target.copy(api.controls.target);
          api.camGoal.azimuth = _spherical.theta;
          api.camGoal.polar = _spherical.phi;
          api.camGoal.radius = _spherical.radius;
          api.camGoal.zoom = api.camera.zoom;
        }
        api.camGoal.azimuth += deltaRadians;
        api.camGoal.active = true;
      },
      zoomBy(multiplier: number) {
        const api = sceneApiRef.current;
        if (!api) return;
        _offsetVec.copy(api.camera.position).sub(api.controls.target);
        _spherical.setFromVector3(_offsetVec);
        if (!api.camGoal.active) {
          api.camGoal.target.copy(api.controls.target);
          api.camGoal.azimuth = _spherical.theta;
          api.camGoal.polar = _spherical.phi;
          api.camGoal.radius = _spherical.radius;
          api.camGoal.zoom = api.camera.zoom;
        }
        api.camGoal.zoom = THREE.MathUtils.clamp(api.camGoal.zoom * multiplier, 0.55, 3.2);
        api.camGoal.active = true;
      },
      resetView() {
        const api = sceneApiRef.current;
        if (!api) return;
        api.camGoal.target.set(0, 1.2, 0);
        api.camGoal.azimuth = Math.PI / 4;
        api.camGoal.polar = Math.atan(Math.SQRT2); // Classic isometric ~54.7° from +Y
        api.camGoal.radius = 42;
        api.camGoal.zoom = 1.0;
        api.camGoal.active = true;
      },
      focusPlot(plot: CityPlotTask) {
        const api = sceneApiRef.current;
        if (!api) return;
        _offsetVec.copy(api.camera.position).sub(api.controls.target);
        _spherical.setFromVector3(_offsetVec);
        api.camGoal.target.set(
          plot.worldX,
          plot.isCompleted ? Math.min(3.0, plot.buildingHeight * 0.35) : 0.8,
          plot.worldZ
        );
        api.camGoal.azimuth = _spherical.theta;
        api.camGoal.polar = _spherical.phi;
        api.camGoal.radius = _spherical.radius;
        api.camGoal.zoom = Math.max(api.camera.zoom, 1.35);
        api.camGoal.active = true;
      },
    }));

    // 1. Initialize Three.js WebGL scene once
    useEffect(() => {
      const container = containerRef.current;
      if (!container) return;

      const isSoftwareGl = (() => {
        const probe = document.createElement('canvas');
        const gl = probe.getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      })();

      const width = container.clientWidth || window.innerWidth;
      const height = container.clientHeight || window.innerHeight;
      const aspect = width / height;
      const frustumSize = 24;

      const renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
      renderer.setSize(width, height);
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      container.appendChild(renderer.domElement);

      const handleContextLost = (e: Event) => {
        e.preventDefault();
        setContextLost(true);
      };
      const handleContextRestored = () => {
        setContextLost(false);
      };
      renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

      const scene = new THREE.Scene();
      const skyColor = new THREE.Color('#dbe7f0');
      scene.background = skyColor;
      scene.fog = new THREE.FogExp2('#dbe7f0', 0.0085);

      // Studio / outdoor environment map on every device
      const pmremGenerator = new THREE.PMREMGenerator(renderer);
      const envTexture = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTexture;
      pmremGenerator.dispose();

      // Orthographic Isometric Camera
      const camera = new THREE.OrthographicCamera(
        (-frustumSize * aspect) / 2,
        (frustumSize * aspect) / 2,
        frustumSize / 2,
        -frustumSize / 2,
        0.5,
        220
      );
      camera.position.set(29.7, 25.4, 29.7);
      camera.lookAt(0, 1.2, 0);

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.target.set(0, 1.2, 0);
      controls.enableDamping = !isSoftwareGl;
      controls.dampingFactor = 0.07;
      controls.minPolarAngle = 0.28;
      controls.maxPolarAngle = Math.PI / 2 - 0.14;
      controls.minZoom = 0.55;
      controls.maxZoom = 3.2;
      controls.panSpeed = 0.85;
      controls.rotateSpeed = 0.75;
      controls.update();

      // Balanced 3-point warm/cool outdoor lighting rig (single shadow caster)
      const hemiLight = new THREE.HemisphereLight('#e0f2fe', '#7c6a58', 0.75);
      scene.add(hemiLight);

      const keyLight = new THREE.DirectionalLight('#fff5e4', 1.85);
      keyLight.position.set(24, 38, 18);
      keyLight.castShadow = !isSoftwareGl;
      keyLight.shadow.mapSize.width = 2048;
      keyLight.shadow.mapSize.height = 2048;
      keyLight.shadow.camera.near = 4;
      keyLight.shadow.camera.far = 110;
      const d = 32;
      keyLight.shadow.camera.left = -d;
      keyLight.shadow.camera.right = d;
      keyLight.shadow.camera.top = d;
      keyLight.shadow.camera.bottom = -d;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
      scene.add(keyLight);

      const rimLight = new THREE.DirectionalLight('#bae6fd', 0.65);
      rimLight.position.set(-22, 16, -24);
      scene.add(rimLight);

      // Selection and hover ground rings
      const selectionRing = new THREE.Mesh(
        new THREE.RingGeometry(2.22, 2.48, 32),
        new THREE.MeshBasicMaterial({
          color: '#0f766e',
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.92,
        })
      );
      selectionRing.rotation.x = -Math.PI / 2;
      selectionRing.position.y = 0.095;
      selectionRing.visible = false;
      scene.add(selectionRing);

      const hoverRing = new THREE.Mesh(
        new THREE.RingGeometry(2.18, 2.38, 32),
        new THREE.MeshBasicMaterial({
          color: '#f59e0b',
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.85,
        })
      );
      hoverRing.rotation.x = -Math.PI / 2;
      hoverRing.position.y = 0.092;
      hoverRing.visible = false;
      scene.add(hoverRing);

      const cityRoot = new THREE.Group();
      scene.add(cityRoot);

      const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();

      const camGoal = {
        active: false,
        target: new THREE.Vector3(0, 1.2, 0),
        azimuth: Math.PI / 4,
        polar: Math.atan(Math.SQRT2),
        radius: 42,
        zoom: 1.0,
      };

      const onControlStart = () => {
        camGoal.active = false;
      };
      controls.addEventListener('start', onControlStart);

      sceneApiRef.current = {
        scene,
        camera,
        controls,
        maxAnisotropy,
        cityRoot,
        plotsMap: new Map(),
        plotGroups: new Map(),
        stormClouds: [],
        risingAnims: [],
        selectionRing,
        hoverRing,
        frustumSize,
        camGoal,
      };

      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }

      // Raycaster setup (layer 1 proxy boxes only)
      const raycaster = new THREE.Raycaster();
      raycaster.layers.set(1);
      const pointerNdc = new THREE.Vector2();
      let pointerDownX = 0;
      let pointerDownY = 0;
      let lastHoverCheck = 0;

      const updatePointerNdc = (e: PointerEvent) => {
        const rect = renderer.domElement.getBoundingClientRect();
        pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      };

      const pickPlotAtPointer = (e: PointerEvent): CityPlotTask | null => {
        const api = sceneApiRef.current;
        if (!api) return null;
        updatePointerNdc(e);
        raycaster.setFromCamera(pointerNdc, api.camera);
        const hits = raycaster.intersectObjects(api.cityRoot.children, true);
        for (const hit of hits) {
          const taskId = hit.object.userData?.taskId as string | undefined;
          if (taskId && api.plotsMap.has(taskId)) {
            return api.plotsMap.get(taskId) ?? null;
          }
        }
        return null;
      };

      const handlePointerDown = (e: PointerEvent) => {
        pointerDownX = e.clientX;
        pointerDownY = e.clientY;
      };

      const handlePointerUp = (e: PointerEvent) => {
        const dist = Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY);
        if (dist > 6) return; // Dragging camera, not a click
        const picked = pickPlotAtPointer(e);
        if (picked) {
          playPlotSelectSound(mutedRef.current);
          onSelectPlotRef.current(picked);
        }
      };

      const handlePointerMove = (e: PointerEvent) => {
        const now = performance.now();
        if (now - lastHoverCheck < 35) return;
        lastHoverCheck = now;

        const api = sceneApiRef.current;
        if (!api) return;
        const picked = pickPlotAtPointer(e);
        if (picked) {
          renderer.domElement.style.cursor = 'pointer';
          api.hoverRing.position.set(picked.worldX, 0.092, picked.worldZ);
          api.hoverRing.visible = true;
          setHoverInfo({
            plot: picked,
            x: e.clientX,
            y: e.clientY,
          });
        } else {
          renderer.domElement.style.cursor = 'grab';
          api.hoverRing.visible = false;
          setHoverInfo((prev) => (prev ? null : prev));
        }
      };

      const handlePointerLeave = () => {
        const api = sceneApiRef.current;
        if (api) api.hoverRing.visible = false;
        setHoverInfo(null);
      };

      renderer.domElement.addEventListener('pointerdown', handlePointerDown);
      renderer.domElement.addEventListener('pointerup', handlePointerUp);
      renderer.domElement.addEventListener('pointermove', handlePointerMove);
      renderer.domElement.addEventListener('pointerleave', handlePointerLeave);

      const handleResize = () => {
        const w = container.clientWidth || window.innerWidth;
        const h = container.clientHeight || window.innerHeight;
        const a = w / h;
        camera.left = (-frustumSize * a) / 2;
        camera.right = (frustumSize * a) / 2;
        camera.top = frustumSize / 2;
        camera.bottom = -frustumSize / 2;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      };
      window.addEventListener('resize', handleResize);

      // Paced render loop (rAF on GPU, afterDraw on software WebGL)
      let frameId = 0;
      let disposed = false;
      const clock = new THREE.Clock();

      function afterDraw(cb: () => void) {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      }

      const tick = () => {
        if (disposed) return;
        const delta = Math.min(0.1, clock.getDelta());
        const elapsed = clock.getElapsedTime();
        const api = sceneApiRef.current;

        if (api) {
          // Smooth camera transitions via exponential damping
          if (api.camGoal.active) {
            _offsetVec.copy(api.camera.position).sub(api.controls.target);
            _spherical.setFromVector3(_offsetVec);

            _targetGoal.copy(api.camGoal.target);
            api.controls.target.lerp(_targetGoal, 1 - Math.exp(-8 * delta));

            const nextAzimuth = THREE.MathUtils.damp(_spherical.theta, api.camGoal.azimuth, 8, delta);
            const nextPolar = THREE.MathUtils.damp(_spherical.phi, api.camGoal.polar, 8, delta);
            const nextRadius = THREE.MathUtils.damp(_spherical.radius, api.camGoal.radius, 8, delta);

            _spherical.set(nextRadius, nextPolar, nextAzimuth);
            _desiredPos.setFromSpherical(_spherical).add(api.controls.target);
            api.camera.position.copy(_desiredPos);

            api.camera.zoom = THREE.MathUtils.damp(api.camera.zoom, api.camGoal.zoom, 9, delta);
            api.camera.updateProjectionMatrix();

            const donePos =
              api.controls.target.distanceTo(api.camGoal.target) < 0.03 &&
              Math.abs(nextAzimuth - api.camGoal.azimuth) < 0.005 &&
              Math.abs(api.camera.zoom - api.camGoal.zoom) < 0.005;
            if (donePos) {
              api.camGoal.active = false;
            }
          }

          api.controls.update();

          // Update animated storm clouds (rain + lightning)
          for (let i = 0; i < api.stormClouds.length; i++) {
            api.stormClouds[i].update(elapsed, delta);
          }

          // Update active building-rise animations
          for (let i = api.risingAnims.length - 1; i >= 0; i--) {
            const anim = api.risingAnims[i];
            anim.elapsed += delta;
            const p = Math.min(1, anim.elapsed / anim.duration);
            // Elastic spring overshoot for satisfying construction pop
            const c1 = 1.70158;
            const c3 = c1 + 1;
            const backOut = 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2);
            const scaleY = Math.max(0.02, backOut);
            const xzScale = 0.86 + 0.14 * Math.min(1, p * 1.6);
            anim.group.scale.set(xzScale, scaleY, xzScale);
            anim.burst.update(p);

            if (p >= 1) {
              anim.group.scale.set(1, 1, 1);
              api.cityRoot.remove(anim.burst.group);
              disposeObject3D(anim.burst.group);
              api.risingAnims.splice(i, 1);
            }
          }
        }

        renderer.render(scene, camera);

        if (isSoftwareGl) {
          afterDraw(tick);
        } else {
          frameId = requestAnimationFrame(tick);
        }
      };

      if (isSoftwareGl) {
        frameId = window.setTimeout(tick, 16);
      } else {
        frameId = requestAnimationFrame(tick);
      }

      return () => {
        disposed = true;
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
        window.removeEventListener('resize', handleResize);
        controls.removeEventListener('start', onControlStart);
        renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
        renderer.domElement.removeEventListener('pointerup', handlePointerUp);
        renderer.domElement.removeEventListener('pointermove', handlePointerMove);
        renderer.domElement.removeEventListener('pointerleave', handlePointerLeave);
        renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
        renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
        controls.dispose();
        disposeObject3D(scene);
        envTexture.dispose();
        renderer.dispose();
        if (renderer.domElement.parentNode === container) {
          container.removeChild(renderer.domElement);
        }
        sceneApiRef.current = null;
      };
    }, []);

    // 2. Rebuild city environment + plots/buildings when tasks change
    useEffect(() => {
      const api = sceneApiRef.current;
      if (!api) return;

      // Clear previous city meshes cleanly
      while (api.cityRoot.children.length > 0) {
        const child = api.cityRoot.children[0];
        api.cityRoot.remove(child);
        disposeObject3D(child);
      }
      api.plotsMap.clear();
      api.plotGroups.clear();
      api.stormClouds = [];
      api.risingAnims = [];

      const envGroup = createCityEnvironmentGroup(gridCols, gridRows, api.maxAnisotropy);
      api.cityRoot.add(envGroup);

      const prevStatuses = prevStatusMapRef.current;
      const nextStatuses = new Map<string, boolean>();

      for (const plot of plots) {
        api.plotsMap.set(plot.task.id, plot);
        nextStatuses.set(plot.task.id, plot.isCompleted);

        const wasPreviouslyActive = prevStatuses.get(plot.task.id) === false;

        if (plot.isCompleted) {
          const bldg = createBuildingGroup(plot, api.maxAnisotropy);
          api.cityRoot.add(bldg);
          api.plotGroups.set(plot.task.id, bldg);

          // Animate building rising when transitioning from active plot -> completed!
          if (wasPreviouslyActive) {
            bldg.scale.set(0.86, 0.02, 0.86);
            const burst = createConstructionBurst(plot.worldX, plot.worldZ);
            api.cityRoot.add(burst.group);
            api.risingAnims.push({
              group: bldg,
              burst,
              elapsed: 0,
              duration: 1.15,
            });
          }
        } else {
          const lot = createEmptyPlotGroup(plot, api.maxAnisotropy);
          api.cityRoot.add(lot);
          api.plotGroups.set(plot.task.id, lot);

          if (plot.isOverdue) {
            const storm = createStormCloudGroup(plot.worldX, plot.worldZ, plot.task.id);
            api.cityRoot.add(storm.group);
            api.stormClouds.push(storm);
          }
        }
      }

      prevStatusMapRef.current = nextStatuses;
    }, [plots, gridCols, gridRows]);

    // 3. Sync selection ground ring
    useEffect(() => {
      const api = sceneApiRef.current;
      if (!api) return;
      if (!selectedTaskId) {
        api.selectionRing.visible = false;
        return;
      }
      const selected = api.plotsMap.get(selectedTaskId);
      if (selected) {
        api.selectionRing.position.set(selected.worldX, 0.095, selected.worldZ);
        api.selectionRing.visible = true;
      } else {
        api.selectionRing.visible = false;
      }
    }, [selectedTaskId, plots]);

    return (
      <div className="relative w-full h-full select-none">
        <div ref={containerRef} className="w-full h-full" />

        {contextLost && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-900/90 text-white p-6">
            <div className="max-w-sm text-center space-y-2">
              <p className="font-display text-lg font-semibold">Contexto 3D interrompido</p>
              <p className="text-sm text-slate-300">
                O navegador suspendeu a aceleração gráfica. Recarregue a página para restaurar a cidade.
              </p>
            </div>
          </div>
        )}

        {hoverInfo && (
          <div
            className="pointer-events-none fixed z-20 max-w-xs rounded-lg border border-slate-200 bg-white/95 px-3 py-2 shadow-lg text-slate-900"
            style={{
              left: Math.min(hoverInfo.x + 14, window.innerWidth - 260),
              top: Math.max(12, hoverInfo.y - 54),
            }}
          >
            <p className="text-xs font-semibold leading-snug truncate">{hoverInfo.plot.task.title}</p>
            <p className="mt-0.5 text-[11px] text-slate-600 flex items-center gap-1.5">
              {hoverInfo.plot.isCompleted ? (
                <span>
                  {hoverInfo.plot.tierLabel} · {hoverInfo.plot.buildingFloors} andares
                </span>
              ) : hoverInfo.plot.isOverdue ? (
                <span className="text-red-600 font-medium">
                  Prazo vencido · {hoverInfo.plot.dueLabel ?? 'Atrasada'}
                </span>
              ) : (
                <span>
                  Lote ativo{hoverInfo.plot.dueLabel ? ` · Vence ${hoverInfo.plot.dueLabel}` : ''}
                </span>
              )}
            </p>
          </div>
        )}
      </div>
    );
  }
);
