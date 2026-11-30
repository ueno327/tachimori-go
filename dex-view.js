import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

const models = new Map()
const loader = new GLTFLoader()

const loadModel = (url) => {
    let pending = models.get(url)
    if (!pending) {
        pending = loader.loadAsync(url + (url.includes('?') ? '&' : '?') + 'v=3')
        models.set(url, pending)
    }
    return pending
}

const mountPortrait = (canvas) => {
    const url = canvas.dataset.model
    if (!url) return
    const renderer = new THREE.WebGLRenderer({canvas, alpha: true, antialias: true})
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(28, 1, 0.01, 100)
    const fill = new THREE.HemisphereLight(0xffffff, 0x3a3a3a, 1.6)
    const key = new THREE.DirectionalLight(0xffffff, 1.8)
    key.position.set(6, 2, 0)
    const sideA = new THREE.DirectionalLight(0xffffff, 0.7)
    sideA.position.set(2, 1, 5)
    const sideB = new THREE.DirectionalLight(0xffffff, 0.7)
    sideB.position.set(2, 1, -5)
    scene.add(fill, key, sideA, sideB)

    let ready = false
    const resize = () => {
        const width = canvas.clientWidth
        const height = canvas.clientHeight
        if (!width || !height) return
        renderer.setSize(width, height, false)
        camera.aspect = width / height
        camera.updateProjectionMatrix()
        if (ready) renderer.render(scene, camera)
    }

    loadModel(url).then((gltf) => {
        const model = gltf.scene.clone(true)
        model.traverse((child) => {
            if (!child.isMesh) return
            const materials = Array.isArray(child.material) ? child.material : [child.material]
            for (const material of materials) {
                if (!material || material.name) continue
                material.metalness = 0
                material.roughness = 0.45
                material.color.set(0xffffff)
            }
        })
        scene.add(model)
        const box = new THREE.Box3().setFromObject(model)
        const center = box.getCenter(new THREE.Vector3())
        const size = box.getSize(new THREE.Vector3())
        const radius = Math.max(size.x, size.y, size.z) * 0.55
        const distance = radius / Math.sin(THREE.MathUtils.degToRad(14))
        camera.position.set(center.x + distance, center.y, center.z)
        camera.near = Math.max(distance / 100, 0.01)
        camera.far = distance * 10
        camera.lookAt(center)
        camera.updateProjectionMatrix()
        ready = true
        resize()
    }).catch(() => {
        canvas.hidden = true
    })

    new ResizeObserver(resize).observe(canvas)
}

window.ritMountPortrait = mountPortrait
for (const canvas of window.ritPortraits || []) mountPortrait(canvas)
window.ritPortraits = []
