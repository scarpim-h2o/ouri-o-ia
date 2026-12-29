/**
 * ============================================================================
 * MÓDULO DO MUNDO 3D (world3d.js)
 * Estética Low-Poly clara com bétulas de tronco branco, pinheiros, arbustos
 * geométricos, cabana de madeira, quadro de mural 3D, PC, lago e fogueira!
 * ============================================================================
 */

export class World3D {
    constructor(container, memoryManager) {
        this.container = container;
        this.memory = memoryManager;
        this.timeMode = 'real';
        this.fastTimeHours = 11.5;

        this.POIS = {
            center: new THREE.Vector3(0, 0, 0.5),
            bush: new THREE.Vector3(-3.4, 0, -1.8),
            pond: new THREE.Vector3(3.1, 0, 2.2),
            pcDesk: new THREE.Vector3(3.2, 0, -1.6),
            campfire: new THREE.Vector3(0, 0, -2.5),
            bedLog: new THREE.Vector3(-2.6, 0, 2.4),
            cabin: new THREE.Vector3(-3.6, 0, -4.4),
            muralBoard: new THREE.Vector3(1.4, 0, -4.0)
        };

        this.camAngle = 0.35;
        this.camHeight = 4.3;
        this.camDistance = 8.8;
        this.isDragging = false;
        this.prevPointer = { x: 0, y: 0 };

        this.fireParticles = [];
        this.fireflies = [];
        this.muralSlots = [];
        this.builtMeshes = {};

        this.initScene();
        this.buildForest();
        this.buildCabin();
        this.buildMuralBoard();
        this.buildCelestialBodies();
        this.syncBuiltStructures();
        this.setupCameraControls();
    }

    initScene() {
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0x93c5fd);
        this.scene.fog = new THREE.FogExp2(0xbfdbfe, 0.026);

        this.camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.1, 120);

        this.renderer = new THREE.WebGLRenderer({ antialias: window.devicePixelRatio < 2.5, powerPreference: 'high-performance' });
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        const isMobile = Math.min(window.innerWidth, window.innerHeight) < 700 || /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
        this.isMobile = isMobile;
        this.maxPixelRatio = isMobile ? 1.5 : 2;
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, this.maxPixelRatio));
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        this.container.appendChild(this.renderer.domElement);

        this.ambientLight = new THREE.AmbientLight(0xdbeafe, 0.85);
        this.scene.add(this.ambientLight);

        this.sunLight = new THREE.DirectionalLight(0xfffbeb, 1.25);
        this.sunLight.position.set(10, 16, 8);
        this.sunLight.castShadow = true;
        const shadowRes = isMobile ? 512 : 1024;
        this.sunLight.shadow.mapSize.width = shadowRes;
        this.sunLight.shadow.mapSize.height = shadowRes;
        this.scene.add(this.sunLight);

        const onResize = () => {
            const w = window.innerWidth, h = window.innerHeight;
            this.camera.aspect = w / h;
            // Telas estreitas (retrato): campo de visão maior para enquadrar o cenário
            this.camera.fov = w / h < 0.8 ? 62 : 48;
            this.camera.updateProjectionMatrix();
            this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, this.maxPixelRatio));
            this.renderer.setSize(w, h);
        };
        window.addEventListener('resize', onResize);
        window.addEventListener('orientationchange', () => setTimeout(onResize, 200));
        onResize();
    }

    buildForest() {
        // Grama verde-clara vibrante estilo low-poly
        const ground = new THREE.Mesh(
            new THREE.CylinderGeometry(17, 17, 0.6, 32),
            new THREE.MeshStandardMaterial({ color: 0x84cc16, roughness: 0.88 })
        );
        ground.position.y = -0.3;
        ground.receiveShadow = true;
        this.scene.add(ground);

        // Clareira arenosa/terra clara no centro
        const dirt = new THREE.Mesh(
            new THREE.CylinderGeometry(5.2, 5.6, 0.05, 24),
            new THREE.MeshStandardMaterial({ color: 0xb08968, roughness: 0.95 })
        );
        dirt.position.y = 0.01;
        dirt.receiveShadow = true;
        this.scene.add(dirt);

        // Mistura de Pinheiros e Bétulas de tronco branco ao redor
        const treeCoords = [
            [-6.5, -5.5, 'birch'], [-8.2, 1, 'pine'], [-5.5, 6.2, 'birch'],
            [0, -8.5, 'pine'], [6.5, -6.2, 'birch'], [8.2, 0, 'pine'],
            [5.5, 6.2, 'birch'], [-2, 8.2, 'pine'], [7.2, 4.2, 'birch'], [-7.2, -2, 'pine']
        ];
        treeCoords.forEach(([x, z, type]) => {
            const tree = type === 'birch' ? this.createBirchTree() : this.createPineTree();
            tree.position.set(x, 0, z);
            const s = 0.88 + Math.random() * 0.45;
            tree.scale.set(s, s, s);
            this.scene.add(tree);
        });

        // Arbusto geométrico com frutinhas vermelhas
        const bushGroup = new THREE.Group();
        bushGroup.position.copy(this.POIS.bush);
        const bushMesh = new THREE.Mesh(
            new THREE.IcosahedronGeometry(0.95, 0),
            new THREE.MeshStandardMaterial({ color: 0x4d7c0f, roughness: 0.8, flatShading: true })
        );
        bushMesh.position.y = 0.72;
        bushMesh.castShadow = true;
        bushGroup.add(bushMesh);

        const berryGeo = new THREE.SphereGeometry(0.11, 8, 8);
        const berryMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0x7f1d1d, emissiveIntensity: 0.25 });
        [[0.5, 1.1, 0.5], [-0.4, 1.2, 0.6], [0.2, 0.8, 0.85], [-0.6, 0.9, -0.4], [0.6, 1.0, -0.4]].forEach(([bx, by, bz]) => {
            const b = new THREE.Mesh(berryGeo, berryMat);
            b.position.set(bx, by, bz);
            bushGroup.add(b);
        });
        this.scene.add(bushGroup);

        // Florzinhas e pedras decorativas
        const flowerColors = [0xfef08a, 0xf472b6, 0xffffff];
        [[-1.8, -3.5], [2.4, -3.2], [-4.5, 1.5], [4.4, 0.4], [1.1, 3.8]].forEach(([fx, fz], i) => {
            const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.25, 5), new THREE.MeshStandardMaterial({ color: 0x16a34a }));
            stem.position.set(fx, 0.125, fz);
            this.scene.add(stem);
            const petal = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 6), new THREE.MeshStandardMaterial({ color: flowerColors[i % flowerColors.length] }));
            petal.position.set(fx, 0.26, fz);
            this.scene.add(petal);
        });

        this.buildPCDesk();
        this.buildPond();
        this.buildCampfire();

        const benchLog = new THREE.Mesh(
            new THREE.CylinderGeometry(0.28, 0.28, 1.6, 8),
            new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.85 })
        );
        benchLog.position.set(this.POIS.bedLog.x, 0.25, this.POIS.bedLog.z);
        benchLog.rotation.z = Math.PI / 2;
        benchLog.rotation.y = 0.5;
        benchLog.castShadow = true;
        this.scene.add(benchLog);
    }

    createPineTree() {
        const group = new THREE.Group();
        const trunk = new THREE.Mesh(
            new THREE.CylinderGeometry(0.24, 0.36, 2.2, 6),
            new THREE.MeshStandardMaterial({ color: 0x7c4a2d, roughness: 0.9, flatShading: true })
        );
        trunk.position.y = 1.1;
        trunk.castShadow = true;
        group.add(trunk);

        const leavesMat = new THREE.MeshStandardMaterial({ color: 0x4d7c0f, roughness: 0.85, flatShading: true });
        const c1 = new THREE.Mesh(new THREE.ConeGeometry(1.5, 2.4, 6), leavesMat);
        c1.position.y = 2.8;
        c1.castShadow = true;
        group.add(c1);

        const c2 = new THREE.Mesh(new THREE.ConeGeometry(1.12, 2.0, 6), leavesMat);
        c2.position.y = 4.0;
        c2.castShadow = true;
        group.add(c2);
        return group;
    }

    createBirchTree() {
        const group = new THREE.Group();
        const trunk = new THREE.Mesh(
            new THREE.CylinderGeometry(0.2, 0.26, 2.6, 6),
            new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.75, flatShading: true })
        );
        trunk.position.y = 1.3;
        trunk.castShadow = true;
        group.add(trunk);

        // Marcas escuras típicas de bétula
        [0.7, 1.4, 2.0].forEach((my, i) => {
            const mark = new THREE.Mesh(
                new THREE.BoxGeometry(0.45, 0.1, 0.45),
                new THREE.MeshStandardMaterial({ color: 0x334155 })
            );
            mark.position.set(0, my, 0);
            mark.rotation.y = i * 0.8;
            group.add(mark);
        });

        const crownMat = new THREE.MeshStandardMaterial({ color: 0x65a30d, roughness: 0.8, flatShading: true });
        const c1 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.25, 0), crownMat);
        c1.position.y = 3.1;
        c1.castShadow = true;
        group.add(c1);

        const c2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.9, 0), crownMat);
        c2.position.set(0.4, 3.9, 0.2);
        c2.castShadow = true;
        group.add(c2);
        return group;
    }

    buildCabin() {
        const cabin = new THREE.Group();
        cabin.position.copy(this.POIS.cabin);
        cabin.rotation.y = 0.45;

        const wallMat = new THREE.MeshStandardMaterial({ color: 0x7c4a2d, roughness: 0.85 });
        const roofMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.9 });
        const doorMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 });
        this.cabinWindowMat = new THREE.MeshStandardMaterial({
            color: 0xfef08a,
            emissive: 0xfacc15,
            emissiveIntensity: 0.45
        });

        const body = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.7, 1.9), wallMat);
        body.position.y = 0.85;
        body.castShadow = true;
        body.receiveShadow = true;
        cabin.add(body);

        const roof = new THREE.Mesh(new THREE.ConeGeometry(1.75, 1.15, 4), roofMat);
        roof.position.y = 2.25;
        roof.rotation.y = Math.PI / 4;
        roof.castShadow = true;
        cabin.add(roof);

        const door = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.05, 0.08), doorMat);
        door.position.set(0.25, 0.525, 0.95);
        cabin.add(door);

        const knob = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 8), new THREE.MeshStandardMaterial({ color: 0xf8fafc }));
        knob.position.set(0.42, 0.52, 1.0);
        cabin.add(knob);

        const win = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.08), this.cabinWindowMat);
        win.position.set(-0.48, 0.95, 0.95);
        cabin.add(win);

        this.scene.add(cabin);
    }

    buildMuralBoard() {
        const boardGroup = new THREE.Group();
        boardGroup.position.copy(this.POIS.muralBoard);
        boardGroup.rotation.y = -0.25;

        const postMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.9 });
        const frameMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.8 });
        const corkMat = new THREE.MeshStandardMaterial({ color: 0xd6b88d, roughness: 0.85 });

        [-0.95, 0.95].forEach(px => {
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.9, 0.12), postMat);
            post.position.set(px, 0.95, 0);
            post.castShadow = true;
            boardGroup.add(post);
        });

        const frame = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.35, 0.1), frameMat);
        frame.position.set(0, 1.35, 0);
        frame.castShadow = true;
        boardGroup.add(frame);

        const cork = new THREE.Mesh(new THREE.BoxGeometry(1.98, 1.15, 0.11), corkMat);
        cork.position.set(0, 1.35, 0.01);
        boardGroup.add(cork);

        const slotCoords = [
            [-0.62, 1.62], [0, 1.62], [0.62, 1.62],
            [-0.34, 1.08], [0.34, 1.08]
        ];
        slotCoords.forEach(([sx, sy]) => {
            const paper = new THREE.Mesh(
                new THREE.PlaneGeometry(0.52, 0.42),
                new THREE.MeshBasicMaterial({ color: 0xf8fafc })
            );
            paper.position.set(sx, sy, 0.072);
            boardGroup.add(paper);
            this.muralSlots.push(paper);
        });

        this.scene.add(boardGroup);
    }

    updateMuralBoardTextures() {
        if (!this.memory || this.muralSlots.length === 0) return;
        const recentArts = [...(this.memory.state.artGallery || [])].slice(-5).reverse();

        this.muralSlots.forEach((slotMesh, idx) => {
            const art = recentArts[idx];
            if (!art) return;

            let blobUrl = null;
            const img = new Image();
            img.onload = () => {
                const canvas = document.createElement('canvas');
                canvas.width = 256;
                canvas.height = 192;
                const ctx = canvas.getContext('2d');
                ctx.fillStyle = '#f8fafc';
                ctx.fillRect(0, 0, 256, 192);
                ctx.drawImage(img, 0, 0, 256, 192);

                if (slotMesh.material.map) slotMesh.material.map.dispose();
                const tex = new THREE.CanvasTexture(canvas);
                slotMesh.material.map = tex;
                slotMesh.material.needsUpdate = true;
                if (blobUrl) URL.revokeObjectURL(blobUrl);
            };
            img.onerror = () => {
                if (blobUrl) URL.revokeObjectURL(blobUrl);
            };

            if (art.imgUrl) {
                img.src = art.imgUrl;
            } else if (art.svg) {
                const blob = new Blob([art.svg], { type: 'image/svg+xml;charset=utf-8' });
                blobUrl = URL.createObjectURL(blob);
                img.src = blobUrl;
            }
        });
    }

    syncBuiltStructures() {
        if (!this.memory) return;
        this.memory.state.wishes.forEach(w => {
            if (!w.built || this.builtMeshes[w.id]) return;

            if (w.id === 'wish_pool') {
                const pool = new THREE.Group();
                pool.position.set(-0.2, 0.03, 3.6);
                const border = new THREE.Mesh(
                    new THREE.BoxGeometry(2.2, 0.16, 1.5),
                    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.4 })
                );
                pool.add(border);
                const water = new THREE.Mesh(
                    new THREE.BoxGeometry(1.9, 0.18, 1.2),
                    new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.1, emissive: 0x0284c7, emissiveIntensity: 0.3 })
                );
                pool.add(water);
                this.scene.add(pool);
                this.builtMeshes[w.id] = pool;
            } else if (w.id === 'wish_telescope') {
                const tele = new THREE.Group();
                tele.position.set(1.8, 0, 0.8);
                const tripod = new THREE.Mesh(
                    new THREE.CylinderGeometry(0.06, 0.3, 1.1, 6),
                    new THREE.MeshStandardMaterial({ color: 0x334155 })
                );
                tripod.position.y = 0.55;
                tele.add(tripod);
                const tube = new THREE.Mesh(
                    new THREE.CylinderGeometry(0.11, 0.08, 0.95, 12),
                    new THREE.MeshStandardMaterial({ color: 0xf8fafc, metalness: 0.5 })
                );
                tube.position.set(0, 1.15, 0);
                tube.rotation.x = -0.65;
                tele.add(tube);
                this.scene.add(tele);
                this.builtMeshes[w.id] = tele;
            } else if (w.id === 'wish_garden') {
                const garden = new THREE.Group();
                garden.position.set(-4.3, 0.04, 0.5);
                const bed = new THREE.Mesh(
                    new THREE.BoxGeometry(1.4, 0.1, 1.4),
                    new THREE.MeshStandardMaterial({ color: 0x3f230e })
                );
                garden.add(bed);
                const colors = [0xfacc15, 0xf472b6, 0x38bdf8, 0xfb923c];
                for (let i = 0; i < 6; i++) {
                    const flower = new THREE.Mesh(
                        new THREE.SphereGeometry(0.11, 8, 8),
                        new THREE.MeshStandardMaterial({ color: colors[i % colors.length] })
                    );
                    flower.position.set((Math.random() - 0.5) * 1.0, 0.22, (Math.random() - 0.5) * 1.0);
                    garden.add(flower);
                }
                this.scene.add(garden);
                this.builtMeshes[w.id] = garden;
            }
        });
    }

    buildPCDesk() {
        const deskGroup = new THREE.Group();
        deskGroup.position.copy(this.POIS.pcDesk);
        deskGroup.rotation.y = -0.6;

        const woodMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.85 });
        const tableTop = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.12, 0.9), woodMat);
        tableTop.position.y = 0.85;
        tableTop.castShadow = true;
        deskGroup.add(tableTop);

        const legGeo = new THREE.BoxGeometry(0.12, 0.85, 0.12);
        [[-0.68, -0.34], [0.68, -0.34], [-0.68, 0.34], [0.68, 0.34]].forEach(([lx, lz]) => {
            const leg = new THREE.Mesh(legGeo, woodMat);
            leg.position.set(lx, 0.425, lz);
            deskGroup.add(leg);
        });

        const pcCase = new THREE.Mesh(
            new THREE.BoxGeometry(0.32, 0.55, 0.55),
            new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.5 })
        );
        pcCase.position.set(0.52, 1.18, 0);
        deskGroup.add(pcCase);

        const stand = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.2, 0.14), new THREE.MeshStandardMaterial({ color: 0x94a3b8 }));
        stand.position.set(-0.15, 1.0, -0.1);
        deskGroup.add(stand);

        const frame = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.55, 0.08), new THREE.MeshStandardMaterial({ color: 0xcbd5e1 }));
        frame.position.set(-0.15, 1.32, -0.1);
        deskGroup.add(frame);

        this.pcScreenMesh = new THREE.Mesh(
            new THREE.PlaneGeometry(0.76, 0.46),
            new THREE.MeshBasicMaterial({ color: 0x7dd3fc })
        );
        this.pcScreenMesh.position.set(-0.15, 1.32, -0.058);
        deskGroup.add(this.pcScreenMesh);

        this.scene.add(deskGroup);
    }

    buildPond() {
        const pondGroup = new THREE.Group();
        pondGroup.position.copy(this.POIS.pond);

        const water = new THREE.Mesh(
            new THREE.CylinderGeometry(1.15, 1.15, 0.06, 24),
            new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.15, emissive: 0x0284c7, emissiveIntensity: 0.25 })
        );
        water.position.y = 0.02;
        pondGroup.add(water);

        const rimGeo = new THREE.DodecahedronGeometry(0.2, 0);
        const rimMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.85 });
        for (let i = 0; i < 12; i++) {
            const angle = (i / 12) * Math.PI * 2;
            const rock = new THREE.Mesh(rimGeo, rimMat);
            rock.position.set(Math.cos(angle) * 1.2, 0.08, Math.sin(angle) * 1.2);
            pondGroup.add(rock);
        }
        this.scene.add(pondGroup);
    }

    buildCampfire() {
        const fireGroup = new THREE.Group();
        fireGroup.position.copy(this.POIS.campfire);
        const stoneGeo = new THREE.DodecahedronGeometry(0.22, 0);
        const stoneMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.9 });
        for (let i = 0; i < 8; i++) {
            const a = (i / 8) * Math.PI * 2;
            const stone = new THREE.Mesh(stoneGeo, stoneMat);
            stone.position.set(Math.cos(a) * 0.65, 0.12, Math.sin(a) * 0.65);
            fireGroup.add(stone);
        }

        const woodMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21 });
        const logGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.9, 6);
        const log1 = new THREE.Mesh(logGeo, woodMat);
        log1.position.y = 0.15;
        log1.rotation.z = Math.PI / 2.4;
        fireGroup.add(log1);

        const log2 = new THREE.Mesh(logGeo, woodMat);
        log2.position.y = 0.15;
        log2.rotation.x = Math.PI / 2.4;
        fireGroup.add(log2);

        this.fireLight = new THREE.PointLight(0xf97316, 1.8, 10);
        this.fireLight.position.set(0, 0.7, 0);
        fireGroup.add(this.fireLight);

        const flameMat = new THREE.MeshBasicMaterial({ color: 0xfb923c });
        for (let i = 0; i < 5; i++) {
            const flame = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.45, 5), flameMat);
            flame.position.set((Math.random() - 0.5) * 0.25, 0.35 + i * 0.06, (Math.random() - 0.5) * 0.25);
            fireGroup.add(flame);
            this.fireParticles.push(flame);
        }
        this.scene.add(fireGroup);
    }

    buildCelestialBodies() {
        this.sunMesh = new THREE.Mesh(new THREE.SphereGeometry(1.1, 16, 16), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
        this.scene.add(this.sunMesh);

        this.moonMesh = new THREE.Mesh(new THREE.SphereGeometry(0.85, 16, 16), new THREE.MeshBasicMaterial({ color: 0xe2e8f0 }));
        this.scene.add(this.moonMesh);

        const starGeo = new THREE.BufferGeometry();
        const starCount = 160;
        const positions = new Float32Array(starCount * 3);
        for (let i = 0; i < starCount * 3; i += 3) {
            positions[i] = (Math.random() - 0.5) * 70;
            positions[i + 1] = 10 + Math.random() * 25;
            positions[i + 2] = (Math.random() - 0.5) * 70;
        }
        starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        this.starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 0.22, transparent: true, opacity: 0 });
        this.stars = new THREE.Points(starGeo, this.starMat);
        this.scene.add(this.stars);

        const ffGeo = new THREE.SphereGeometry(0.05, 6, 6);
        const ffMat = new THREE.MeshBasicMaterial({ color: 0xa3e635, transparent: true, opacity: 0 });
        this.fireflyMat = ffMat;
        for (let i = 0; i < 14; i++) {
            const ff = new THREE.Mesh(ffGeo, ffMat);
            ff.userData = {
                baseX: (Math.random() - 0.5) * 10,
                baseY: 0.6 + Math.random() * 1.8,
                baseZ: (Math.random() - 0.5) * 10,
                speed: 0.8 + Math.random() * 1.2,
                phase: Math.random() * Math.PI * 2
            };
            this.scene.add(ff);
            this.fireflies.push(ff);
        }
    }

    toggleTimeMode() {
        this.timeMode = this.timeMode === 'real' ? 'fast' : 'real';
        return this.timeMode;
    }

    getCurrentHourFloat() {
        if (this.timeMode === 'fast') return this.fastTimeHours;
        const now = new Date();
        return now.getHours() + now.getMinutes() / 60;
    }

    isNightTime() {
        const h = this.getCurrentHourFloat();
        return h >= 19 || h < 6;
    }

    getSkyLabel() {
        const h = this.getCurrentHourFloat();
        const hh = String(Math.floor(h)).padStart(2, '0');
        const mm = String(Math.floor((h % 1) * 60)).padStart(2, '0');
        const timeStr = `${hh}:${mm}`;
        if (h >= 6 && h < 12) return `🌅 Manhã (${timeStr})`;
        if (h >= 12 && h < 17) return `☀️ Tarde (${timeStr})`;
        if (h >= 17 && h < 19.5) return `🌇 Entardecer (${timeStr})`;
        return `🌙 Noite (${timeStr})`;
    }

    updateDayNightCycle(dt, elapsed) {
        if (this.timeMode === 'fast') {
            this.fastTimeHours = (this.fastTimeHours + dt * 0.2) % 24;
        }

        const hour = this.getCurrentHourFloat();
        const sunAngle = ((hour - 6) / 24) * Math.PI * 2;
        const radius = 26;

        this.sunMesh.position.set(Math.cos(sunAngle) * radius, Math.sin(sunAngle) * radius, -12);
        this.moonMesh.position.set(-Math.cos(sunAngle) * radius, -Math.sin(sunAngle) * radius, -12);

        const dayFactor = Math.sin(sunAngle);
        const clampedDay = Math.max(0, Math.min(1, (dayFactor + 0.25) / 1.25));

        const nightSky = new THREE.Color(0x070b14);
        const sunsetSky = new THREE.Color(0x9a3412);
        const daySky = new THREE.Color(0x93c5fd);

        let targetSky = new THREE.Color();
        if (dayFactor > 0.15) {
            targetSky.lerpColors(sunsetSky, daySky, Math.min(1, (dayFactor - 0.15) / 0.45));
        } else if (dayFactor > -0.25) {
            targetSky.lerpColors(nightSky, sunsetSky, (dayFactor + 0.25) / 0.4);
        } else {
            targetSky.copy(nightSky);
        }

        this.scene.background.copy(targetSky);
        this.scene.fog.color.copy(targetSky);

        if (dayFactor > -0.1) {
            this.sunLight.position.copy(this.sunMesh.position);
            this.sunLight.intensity = 0.35 + clampedDay * 1.05;
            this.sunLight.color.setHex(dayFactor < 0.25 ? 0xfb923c : 0xfffbeb);
        } else {
            this.sunLight.position.copy(this.moonMesh.position);
            this.sunLight.intensity = 0.3;
            this.sunLight.color.setHex(0x818cf8);
        }

        this.ambientLight.intensity = 0.36 + clampedDay * 0.52;
        const nightAlpha = Math.max(0, Math.min(1, (-dayFactor - 0.05) * 2.5));
        this.starMat.opacity = nightAlpha * 0.9;
        this.fireflyMat.opacity = nightAlpha * (0.6 + Math.sin(elapsed * 4) * 0.4);
        this.fireLight.intensity = (1.1 + (1 - clampedDay) * 1.8) + Math.sin(elapsed * 12) * 0.2;
        if (this.cabinWindowMat) {
            this.cabinWindowMat.emissiveIntensity = 0.25 + nightAlpha * 1.1;
        }
    }

    setupCameraControls() {
        const dom = this.renderer.domElement;
        dom.style.touchAction = 'none';
        const pointers = new Map();
        let pinchDist = 0;
        dom.addEventListener('pointerdown', (e) => {
            pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
            try { dom.setPointerCapture(e.pointerId); } catch (_) {}
            if (pointers.size === 2) {
                const [a, b] = [...pointers.values()];
                pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
            }
            this.isDragging = true;
        });
        dom.addEventListener('pointermove', (e) => {
            const prev = pointers.get(e.pointerId);
            if (!prev) return;
            const cur = { x: e.clientX, y: e.clientY };
            if (pointers.size >= 2) {
                pointers.set(e.pointerId, cur);
                const [a, b] = [...pointers.values()];
                const d = Math.hypot(a.x - b.x, a.y - b.y);
                if (pinchDist) this.camDistance = Math.max(4.5, Math.min(15, this.camDistance - (d - pinchDist) * 0.03));
                pinchDist = d;
                return;
            }
            const k = this.isMobile ? 1.2 : 1;
            this.camAngle -= (cur.x - prev.x) * 0.008 * k;
            this.camHeight = Math.max(1.5, Math.min(9.5, this.camHeight + (cur.y - prev.y) * 0.03 * k));
            pointers.set(e.pointerId, cur);
        });
        const end = (e) => {
            pointers.delete(e.pointerId);
            pinchDist = 0;
            if (pointers.size === 0) this.isDragging = false;
        };
        dom.addEventListener('pointerup', end);
        dom.addEventListener('pointercancel', end);
        dom.addEventListener('wheel', (e) => {
            this.camDistance = Math.max(4.5, Math.min(15, this.camDistance + e.deltaY * 0.005));
        }, { passive: true });
    }

    update(dt, elapsed, focusPos) {
        this.updateDayNightCycle(dt, elapsed);

        this.fireParticles.forEach((f, idx) => {
            f.scale.y = 0.8 + Math.sin(elapsed * 10 + idx) * 0.35;
            f.position.y = 0.35 + Math.abs(Math.sin(elapsed * 7 + idx)) * 0.15;
        });

        this.fireflies.forEach((ff) => {
            const d = ff.userData;
            ff.position.x = d.baseX + Math.sin(elapsed * d.speed + d.phase) * 0.8;
            ff.position.y = d.baseY + Math.cos(elapsed * d.speed * 1.3 + d.phase) * 0.35;
            ff.position.z = d.baseZ + Math.cos(elapsed * d.speed + d.phase) * 0.8;
        });

        const targetCamX = focusPos.x + Math.sin(this.camAngle) * this.camDistance;
        const targetCamZ = focusPos.z + Math.cos(this.camAngle) * this.camDistance;
        this.camera.position.lerp(new THREE.Vector3(targetCamX, this.camHeight, targetCamZ), 0.1);
        this.camera.lookAt(focusPos.x, 1.1, focusPos.z);
    }

    render() {
        this.renderer.render(this.scene, this.camera);
    }
}