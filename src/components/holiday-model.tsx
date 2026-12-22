"use client";

import { useEffect, useRef } from "react";

/** Hiển thị một model 3D (GLB) trên nền trong suốt. Thư viện three chỉ tải khi có ngày lễ. */
export function HolidayModel({ src, className, angle, spin = false }: { src: string; className: string; angle: number; spin?: boolean }) {
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = box.current!;
    let stop = false, dispose = () => {};
    void (async () => {
      const THREE = await import("three");
      const { GLTFLoader } = await import("three/examples/jsm/loaders/GLTFLoader.js");
      const { MeshoptDecoder } = await import("three/examples/jsm/libs/meshopt_decoder.module.js");
      const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(src);
      if (stop) return;

      const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.setSize(el.clientWidth, el.clientHeight);
      el.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      scene.add(new THREE.HemisphereLight(0xffffff, 0x886655, 2.2));
      const sun = new THREE.DirectionalLight(0xffffff, 1.8);
      sun.position.set(2, 3, 4);
      scene.add(sun);

      // Đưa model về giữa khung và lùi máy ảnh vừa đủ để thấy toàn bộ.
      const model = gltf.scene;
      const bounds = new THREE.Box3().setFromObject(model);
      const size = bounds.getSize(new THREE.Vector3());
      model.position.sub(bounds.getCenter(new THREE.Vector3()));
      const pivot = new THREE.Group();
      pivot.add(model);
      pivot.rotation.y = angle;
      scene.add(pivot);

      const aspect = el.clientWidth / el.clientHeight;
      const flat = Math.max(size.x, size.z);
      const half = Math.max(size.y / 2, flat / 2 / aspect) * 1.12;
      const camera = new THREE.OrthographicCamera(-half * aspect, half * aspect, half, -half, 0.1, 100);
      camera.position.set(0, flat * 0.2, 10);
      camera.lookAt(0, 0, 0);

      renderer.setAnimationLoop((time) => {
        if (spin) pivot.rotation.y = angle + time / 4000;
        else pivot.position.y = Math.sin(time / 350) * size.y * 0.02;
        renderer.render(scene, camera);
      });

      dispose = () => {
        renderer.setAnimationLoop(null);
        model.traverse((o) => {
          if (!(o instanceof THREE.Mesh)) return;
          o.geometry.dispose();
          for (const m of [o.material].flat()) {
            (m as import("three").MeshStandardMaterial).map?.dispose();
            m.dispose();
          }
        });
        renderer.dispose();
        renderer.forceContextLoss();
        renderer.domElement.remove();
      };
    })().catch((e) => console.error("Không tải được model 3D", e));
    return () => { stop = true; dispose(); };
  }, [src, angle, spin]);

  return <div ref={box} className={className} aria-hidden />;
}
