/* =========================================
   HARI MAGA
   INTERACTIVE 3D AI ROBOT
========================================= */

import * as THREE from 'three';

import { GLTFLoader } from
'three/addons/loaders/GLTFLoader.js';

import { OrbitControls } from
'three/addons/controls/OrbitControls.js';


console.log("Three.js Loaded Successfully!");
console.log(THREE.REVISION);

// =========================================
// DOM ELEMENTS
// =========================================

const container = document.getElementById('aiRobot');

const loading = document.getElementById('robotLoading');

if (!container) {
    console.error('AI Robot container not found!');
    throw new Error('Missing #aiRobot element');
}


// =========================================
// SCENE
// =========================================

const scene = new THREE.Scene();

scene.background = null;


// =========================================
// CAMERA
// =========================================

const camera = new THREE.PerspectiveCamera(

    35,

    container.clientWidth / container.clientHeight,

    0.1,

    1000

);

camera.position.set(0, 1.5, 5);


// =========================================
// RENDERER
// =========================================

const renderer = new THREE.WebGLRenderer({

    alpha: true,

    antialias: true

});

renderer.setPixelRatio(

    Math.min(window.devicePixelRatio, 2)

);

renderer.setSize(

    container.clientWidth,

    container.clientHeight

);

renderer.outputColorSpace = THREE.SRGBColorSpace;

renderer.toneMapping = THREE.ACESFilmicToneMapping;

renderer.toneMappingExposure = 1.2;


container.appendChild(renderer.domElement);


// =========================================
// LIGHTING
// =========================================

const ambientLight = new THREE.AmbientLight(

    0xffffff,

    2

);

scene.add(ambientLight);


const mainLight = new THREE.DirectionalLight(

    0xffffff,

    3

);

mainLight.position.set(3, 5, 5);

scene.add(mainLight);


const cyanLight = new THREE.PointLight(

    0x00d9ff,

    20,

    10

);

cyanLight.position.set(-2, 2, 2);

scene.add(cyanLight);


// =========================================
// ORBIT CONTROLS
// =========================================

const controls = new OrbitControls(

    camera,

    renderer.domElement

);

controls.enableDamping = true;

controls.enableZoom = false;

controls.enablePan = false;

controls.autoRotate = true;

controls.autoRotateSpeed = 1.2;


// =========================================
// LOAD GLB ROBOT
// =========================================

const loader = new GLTFLoader();

let robot;
let mixer;

const clock = new THREE.Clock();


loader.load(

    new URL('../../../assets/models/ai-robot.glb', import.meta.url).href,

    function (gltf) {

        robot = gltf.scene;

        scene.add(robot);


        // =====================================
        // CENTER ROBOT
        // =====================================

        const box = new THREE.Box3().setFromObject(robot);

        const center = box.getCenter(new THREE.Vector3());

        const size = box.getSize(new THREE.Vector3());


        // Move robot to center

        robot.position.sub(center);


        // =====================================
        // ROBOT SCALING
        // =====================================

        const maxDimension = Math.max(
            size.x,
            size.y,
            size.z
        );

        const targetSize = 2.8;

        const scaleFactor = targetSize / maxDimension;

        robot.scale.setScalar(scaleFactor);


        // =====================================
        // CAMERA AUTO FIT
        // =====================================

        const scaledBox = new THREE.Box3().setFromObject(robot);

        const sphere = scaledBox.getBoundingSphere(
            new THREE.Sphere()
        );

        const radius = sphere.radius;

        const verticalFOV = THREE.MathUtils.degToRad(camera.fov);

        const distance = (radius / Math.sin(verticalFOV / 2)) * 1.25;


        camera.position.set(
            0,
            0,
            distance
        );

        camera.lookAt(0, 0, 0);


        camera.near = 0.01;

        camera.far = distance * 10;

        camera.updateProjectionMatrix();


        // =====================================
        // UPDATE ORBIT CONTROLS
        // =====================================

        controls.target.set(0, 0, 0);

        controls.minDistance = distance * 0.8;

        controls.maxDistance = distance * 2;

        controls.update();


        // =====================================
        // ANIMATIONS
        // =====================================

        if (gltf.animations.length > 0) {

            mixer = new THREE.AnimationMixer(robot);

            gltf.animations.forEach((clip) => {

                mixer.clipAction(clip).play();

            });

        }


        // Hide loading

        loading.style.display = 'none';


        console.log('AI Robot Loaded Successfully!');

        console.log('Robot Dimensions:', size);

        console.log('Camera Distance:', distance);

    },


    function (xhr) {

        if (xhr.total > 0) {

            loading.textContent =

                `Loading Robot ${Math.round(

                    xhr.loaded / xhr.total * 100

                )}%`;

        }

    },


    function (error) {

        console.error('Robot loading failed:', error);

        loading.textContent = 'Unable to load AI Robot';

    }

);

// =========================================
// ANIMATION LOOP
// =========================================

function animate() {

    requestAnimationFrame(animate);

    const delta = clock.getDelta();


    if (mixer) {

        mixer.update(delta);

    }


    controls.update();

    renderer.render(scene, camera);

}


animate();


// =========================================
// RESPONSIVE RESIZE
// =========================================

window.addEventListener('resize', () => {

    const width = container.clientWidth;

    const height = container.clientHeight;


    camera.aspect = width / height;

    camera.updateProjectionMatrix();


    renderer.setSize(width, height);

});