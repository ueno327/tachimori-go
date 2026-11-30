const TARGET_URL = './image-targets/emblem.json'
const MODEL_URL = 'assets/character.glb?v=3'
const REST_POSE = {
    position: [0, -1.68, 1],
    rotation: [0, -0.7071067811865475, 0, 0.7071067811865476],
    scale: 0.58,
}
const HOP_MS = 900
const CATCH_CLIPS = {
    emblem: '球.003アクション',
}

const SPACE_ID = 'a1000000-0000-4000-8000-000000000001'
const CAMERA_ID = 'a1000000-0000-4000-8000-000000000002'
const TARGET_ID = 'a1000000-0000-4000-8000-000000000003'
const CUBE_ID = 'a1000000-0000-4000-8000-000000000004'

const emptyStats = () => ({satiety: 0, feed_count: 0, last_fed_at: null, saved: false})

const statusEl = document.querySelector('#status')
const flashEl = document.querySelector('#flash')
const feedButton = document.querySelector('#feed')
const characterPanel = document.querySelector('#character')

let activeCharacter = null
let stats = emptyStats()
let cubeEid = 0n
let tracking = false
let flashTimer = 0
let catchMotion = null

const renderCharacter = () => {
    characterPanel.hidden = !tracking || !activeCharacter
    feedButton.hidden = characterPanel.hidden
    if (!tracking || !activeCharacter) {
        if (statusEl.dataset.idle) statusEl.textContent = statusEl.dataset.idle
        return
    }
    statusEl.textContent = '認識中'
    document.querySelector('#characterName').textContent = activeCharacter.name
    document.querySelector('#feedCount').textContent = String(stats.feed_count)
    document.querySelector('#satiety').textContent = String(stats.satiety)
    document.querySelector('#lastFed').textContent = formatTime(stats.last_fed_at)
    document.querySelector('#satietyBar').style.width = `${stats.satiety}%`
}

const flash = (text) => {
    flashEl.textContent = text
    clearTimeout(flashTimer)
    flashTimer = setTimeout(() => {
        flashEl.textContent = ''
    }, 1400)
}

window.ritBindCube = (eid) => {
    cubeEid = eid
}

window.ritHideCharacter = () => {
    tracking = false
    activeCharacter = null
    stats = emptyStats()
    statusEl.dataset.idle = 'マーカーを探しています'
    renderCharacter()
}

window.ritShowCharacter = async (markerName) => {
    tracking = true
    statusEl.textContent = '認識中'
    const {data: character, error} = await fetchCharacterByMarker(markerName)
    if (error || !character) {
        activeCharacter = null
        renderCharacter()
        return
    }
    activeCharacter = character
    const {data} = await fetchCharacterStats(character.id)
    stats = data ? {...data, saved: true} : emptyStats()
    renderCharacter()
}

const clipNames = (world, eid) => {
    const animations = world.three?.entityToObject?.get(eid)?.userData?.gltf?.animations || []
    return animations.map((clip) => clip.name)
}

const applyRestPose = (world, eid, stopClip) => {
    world.setPosition(eid, ...REST_POSE.position)
    world.setQuaternion(eid, ...REST_POSE.rotation)
    world.setScale(eid, REST_POSE.scale, REST_POSE.scale, REST_POSE.scale)
    if (!stopClip) return
    const current = window.ecs.GltfModel.get(world, eid)
    window.ecs.GltfModel.set(world, eid, {
        url: current?.url || MODEL_URL,
        animationClip: '',
        loop: true,
        timeScale: 1,
    })
}

const stopCatch = () => {
    if (!catchMotion) return
    const motion = catchMotion
    catchMotion = null
    const world = window.ecs.application.getWorld()
    if (!world || !motion.eid) return
    applyRestPose(world, motion.eid, motion.kind === 'clip')
}

const playHop = (world, eid, progress) => {
    const hop = Math.sin(Math.PI * progress)
    const scale = REST_POSE.scale * (1 + 0.18 * hop)
    world.setScale(eid, scale, scale, scale)
    world.setPosition(
        eid,
        REST_POSE.position[0],
        REST_POSE.position[1],
        REST_POSE.position[2] + 0.92 * hop,
    )
}

const startCatch = (characterId) => {
    const world = window.ecs.application.getWorld()
    if (!world || !cubeEid) return
    stopCatch()
    const clip = CATCH_CLIPS[characterId]
    if (clip && clipNames(world, cubeEid).includes(clip)) {
        const current = window.ecs.GltfModel.get(world, cubeEid)
        window.ecs.GltfModel.set(world, cubeEid, {
            url: current?.url || MODEL_URL,
            animationClip: clip,
            loop: false,
            time: 0,
            timeScale: 1,
        })
        catchMotion = {eid: cubeEid, kind: 'clip', clip}
        return
    }
    catchMotion = {eid: cubeEid, kind: 'hop', started: performance.now()}
}

const tickCatch = (world, eid) => {
    if (!catchMotion || catchMotion.eid !== eid || catchMotion.kind !== 'hop') return
    const progress = (performance.now() - catchMotion.started) / HOP_MS
    if (progress >= 1) {
        stopCatch()
        return
    }
    playHop(world, eid, progress)
}

window.ritPlayCatch = startCatch
window.ritStopCatch = stopCatch

const addToDex = async (characterId) => {
    const local = saveDexEntryLocal(characterId)
    if (db) {
        const {error} = await db.from('dex_entries').insert({
            device_id: deviceId(),
            character_id: characterId,
        })
        if (error && error.code !== '23505') console.warn(error)
        else if (error) {
            flash('図鑑に登録済み')
            return
        }
    }
    if (local.duplicate) {
        flash('図鑑に登録済み')
        return
    }
    flash('図鑑に追加した')
    if (tracking) startCatch(characterId)
}

window.ritRecordTap = () => {
    if (!activeCharacter) return
    addToDex(activeCharacter.id)
}

window.ritFeed = async () => {
    if (!tracking || !activeCharacter) return
    const next = {
        device_id: deviceId(),
        character_id: activeCharacter.id,
        satiety: Math.min(100, stats.satiety + 20),
        feed_count: stats.feed_count + 1,
        last_fed_at: new Date().toISOString(),
    }
    const {error} = await db.from('character_stats').upsert(next, {onConflict: 'device_id,character_id'})
    if (error) {
        flash('餌をあげられなかった')
        return
    }
    stats = {...next, saved: true}
    renderCharacter()
    flash('餌をあげた')
}

feedButton.addEventListener('click', () => window.ritFeed())

const homeScreen = document.querySelector('#home')
const hud = document.querySelector('#hud')
const dexScreen = document.querySelector('#dex-screen')
const bottomNav = document.querySelector('#bottom-nav')
const bottomNavItems = [...document.querySelectorAll('.bottom-nav__item')]

const setBottomNavVisible = (visible) => {
    if (!bottomNav) return
    const show = visible && !document.body.classList.contains('in-tutorial')
    bottomNav.hidden = !show
    document.body.classList.toggle('has-bottom-nav', show)
}

window.ritSetNavVisible = setBottomNavVisible
window.ritEnterHome = () => showHome()

const setActiveTab = (tabName) => {
    if (bottomNav) bottomNav.dataset.tab = tabName
    for (const button of bottomNavItems) {
        const active = button.dataset.tab === tabName
        button.classList.toggle('is-active', active)
        button.setAttribute('aria-current', active ? 'page' : 'false')
    }
}

const showHome = () => {
    if (document.body.classList.contains('in-tutorial')) return
    pauseCamera()
    document.body.classList.remove('ar-on')
    homeScreen.hidden = false
    hud.hidden = true
    dexScreen.hidden = true
    setBottomNavVisible(true)
    setActiveTab('home')
    window.ritHideCharacter()
    window.ritLoadHome?.()
}

const showDex = () => {
    if (document.body.classList.contains('in-tutorial')) return
    pauseCamera()
    document.body.classList.remove('ar-on')
    homeScreen.hidden = true
    hud.hidden = true
    dexScreen.hidden = false
    setBottomNavVisible(true)
    setActiveTab('dex')
    window.ritLoadDex?.()
}

const showScan = () => {
    if (document.body.classList.contains('in-tutorial')) return
    startCamera().catch(showError)
}

for (const button of bottomNavItems) {
    button.addEventListener('click', () => {
        const tab = button.dataset.tab
        if (tab === 'home') showHome()
        else if (tab === 'dex') showDex()
        else if (tab === 'scan') showScan()
    })
}

window.ritLoadTeam?.().then((ready) => {
    if (ready) showHome()
})

const buildScene = (targetName) => ({
    objects: {
        [CAMERA_ID]: {
            id: CAMERA_ID,
            name: 'Camera',
            position: [0, 1.4, 2.2],
            rotation: [0, 0, 0, 1],
            scale: [1, 1, 1],
            geometry: null,
            material: null,
            parentId: SPACE_ID,
            camera: {
                type: 'perspective',
                xr: {
                    xrCameraType: 'world',
                    phone: 'AR',
                    headset: 'AR',
                    desktop: '3D',
                },
            },
            components: {},
            order: 1,
        },
        'a1000000-0000-4000-8000-000000000005': {
            id: 'a1000000-0000-4000-8000-000000000005',
            name: 'Ambient Light',
            position: [0, 2, 0],
            rotation: [0, 0, 0, 1],
            scale: [1, 1, 1],
            geometry: null,
            material: null,
            parentId: SPACE_ID,
            light: {type: 'ambient'},
            components: {},
            order: 0,
        },
        'a1000000-0000-4000-8000-000000000006': {
            id: 'a1000000-0000-4000-8000-000000000006',
            name: 'Directional Light',
            position: [1, 3, 2],
            rotation: [0, 0, 0, 1],
            scale: [1, 1, 1],
            geometry: null,
            material: null,
            parentId: SPACE_ID,
            light: {type: 'directional', intensity: 1},
            components: {},
            order: 0.5,
        },
        [TARGET_ID]: {
            id: TARGET_ID,
            name: 'Emblem',
            position: [0, 0, 0],
            rotation: [0, 0, 0, 1],
            scale: [1, 1, 1],
            geometry: null,
            material: null,
            parentId: SPACE_ID,
            imageTarget: {name: targetName},
            components: {
                'a1000000-0000-4000-8000-000000000007': {
                    id: 'a1000000-0000-4000-8000-000000000007',
                    name: 'emblem-track',
                    parameters: {
                        imageTargetName: targetName,
                        cube: {type: 'entity', id: CUBE_ID},
                    },
                },
            },
            order: 2,
        },
        [CUBE_ID]: {
            id: CUBE_ID,
            name: 'Character',
            position: REST_POSE.position,
            rotation: REST_POSE.rotation,
            scale: [REST_POSE.scale, REST_POSE.scale, REST_POSE.scale],
            geometry: null,
            material: null,
            gltfModel: {
                src: {type: 'asset', asset: MODEL_URL},
                animationClip: '',
                loop: true,
            },
            parentId: TARGET_ID,
            components: {
                'a1000000-0000-4000-8000-000000000008': {
                    id: 'a1000000-0000-4000-8000-000000000008',
                    name: 'emblem-tap',
                    parameters: {},
                },
            },
            order: 3,
        },
    },
    spaces: {
        [SPACE_ID]: {
            id: SPACE_ID,
            name: 'Rit',
            activeCamera: CAMERA_ID,
            includedSpaces: [],
        },
    },
    entrySpaceId: SPACE_ID,
    runtimeVersion: {type: 'version', level: 'major', major: 2, minor: 0, patch: 0},
})

const registerComponents = () => {
    const ecs = window.ecs
    ecs.registerComponent({
        name: 'emblem-track',
        schema: {imageTargetName: ecs.string, cube: ecs.eid},
        schemaDefaults: {imageTargetName: ''},
        stateMachine: ({world, eid, schemaAttribute}) => {
            const cubeOf = () => schemaAttribute.get(eid).cube
            const sameTarget = (event) => event.data?.name === schemaAttribute.get(eid).imageTargetName
            ecs.defineState('default')
                .initial()
                .onEnter(() => {
                    const cube = cubeOf()
                    window.ritBindCube(cube)
                    if (cube) ecs.Hidden.set(world, cube)
                    window.ritHideCharacter()
                })
                .listen(world.events.globalId, 'reality.imagefound', (event) => {
                    if (!sameTarget(event)) return
                    const cube = cubeOf()
                    if (cube) ecs.Hidden.remove(world, cube)
                    window.ritShowCharacter(event.data.name)
                })
                .listen(world.events.globalId, 'reality.imagelost', (event) => {
                    if (!sameTarget(event)) return
                    window.ritStopCatch()
                    const cube = cubeOf()
                    if (cube) ecs.Hidden.set(world, cube)
                    window.ritHideCharacter()
                })
        },
    })

    ecs.registerComponent({
        name: 'emblem-tap',
        tick: (world, {eid}) => tickCatch(world, eid),
        stateMachine: ({eid}) => {
            ecs.defineState('default')
                .initial()
                .listen(eid, ecs.input.SCREEN_TOUCH_START, () => {
                    window.ritRecordTap()
                })
                .listen(eid, 'gltf-animation-finished', (event) => {
                    if (catchMotion?.kind !== 'clip' || catchMotion.clip !== event.data?.name) return
                    window.ritStopCatch()
                })
        },
    })
}

let arReady = false
let arStarting = false
let componentsReady = false

const loadScript = (src, attrs = {}) => new Promise((resolve, reject) => {
    const exists = [...document.scripts].some((script) => script.src === new URL(src, location.href).href)
    if (exists && (src.includes('xr.js') ? window.XR8 : true)) {
        resolve()
        return
    }
    const script = document.createElement('script')
    script.src = src
    if (attrs.crossOrigin) script.crossOrigin = attrs.crossOrigin
    if (attrs.async) script.async = true
    Object.entries(attrs.dataset || {}).forEach(([key, value]) => {
        script.dataset[key] = value
    })
    script.onload = resolve
    script.onerror = () => reject(new Error(`failed ${src}`))
    document.head.appendChild(script)
})

const waitForXR8 = () => new Promise((resolve, reject) => {
    if (window.XR8) {
        resolve()
        return
    }
    const timer = setTimeout(() => reject(new Error('XRの起動がタイムアウトした')), 20000)
    window.addEventListener('xrloaded', () => {
        clearTimeout(timer)
        resolve()
    }, {once: true})
})

const pauseCamera = () => {
    try {
        window.XR8?.pause?.()
    } catch (error) {
        console.warn(error)
    }
}

const startCamera = async () => {
    homeScreen.hidden = true
    dexScreen.hidden = true
    hud.hidden = false
    document.body.classList.add('ar-on')
    statusEl.textContent = 'カメラを準備しています'

    if (arReady) {
        try {
            window.XR8?.resume?.()
        } catch (error) {
            console.warn(error)
        }
        setActiveTab('scan')
        statusEl.dataset.idle = 'マーカーを探しています'
        if (!tracking) statusEl.textContent = 'マーカーを探しています'
        return
    }
    if (arStarting) return
    arStarting = true
    setActiveTab('scan')

    await Promise.all([
        loadScript('./external/runtime/runtime.js', {crossOrigin: 'anonymous'}),
        fetch(TARGET_URL).then(async (response) => {
            if (!response.ok) throw new Error(`marker json ${response.status}`)
            return response.json()
        }),
    ]).then(async ([, target]) => {
        target.loadAutomatically = true
        await loadScript('https://cdn.jsdelivr.net/npm/@8thwall/engine-binary@1/dist/xr.js', {
            async: true,
            crossOrigin: 'anonymous',
            dataset: {preloadChunks: 'slam'},
        })
        await waitForXR8()
        XR8.XrController.configure({imageTargetData: [target]})
        if (!componentsReady) {
            registerComponents()
            componentsReady = true
        }
        await window.ecs.application.init(buildScene(target.name))
        arReady = true
        statusEl.dataset.idle = 'マーカーを探しています'
        if (!tracking) statusEl.textContent = 'マーカーを探しています'
    }).finally(() => {
        arStarting = false
    })
}

const showError = (error) => {
    console.error(error)
    window.__bootError = error && error.stack ? error.stack : String(error)
    homeScreen.hidden = true
    dexScreen.hidden = true
    hud.hidden = false
    setBottomNavVisible(true)
    setActiveTab('scan')
    statusEl.textContent = '起動に失敗しました'
    flashEl.textContent = error && error.message ? error.message : String(error)
}
