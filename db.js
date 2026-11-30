const DEVICE_KEY = 'rit-device-id'
const SUPABASE_URL = 'https://vfajjrwlzyfixmwqthaj.supabase.co'
const SUPABASE_KEY = 'sb_publishable_KSTzf-G8swB1G7mD6X1L3Q_gk4-2y_h'

const deviceId = () => {
    let id = localStorage.getItem(DEVICE_KEY)
    if (!id) {
        id = crypto.randomUUID()
        localStorage.setItem(DEVICE_KEY, id)
    }
    return id
}

const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
    global: {headers: {'x-device-id': deviceId()}},
})

const formatTime = (iso) => {
    if (!iso) return 'まだない'
    return new Date(iso).toLocaleString('ja-JP', {
        month: 'numeric',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    })
}

const fetchDexEntries = () => db
    .from('dex_entries')
    .select('character_id, caught_at, characters(name, summary)')
    .order('caught_at', {ascending: true})

const fetchCharacterByMarker = (markerName) => db
    .from('characters')
    .select('id, name')
    .eq('marker_name', markerName)
    .maybeSingle()

const fetchCharacterStats = (characterId) => db
    .from('character_stats')
    .select('satiety, feed_count, last_fed_at')
    .eq('character_id', characterId)
    .maybeSingle()

const fetchAllStats = () => db
    .from('character_stats')
    .select('character_id, satiety, feed_count')
