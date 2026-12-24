// Google's direct script loader. Only the key comes from same-origin configuration.
export function mapsScriptUrl(key) {
    if (typeof key !== 'string' || !/^AIza[\w-]{35}$/.test(key)) throw Error('Invalid map configuration');
    const url = new URL('https://maps.googleapis.com/maps/api/js');
    url.search = new URLSearchParams({
        key, loading: 'async', libraries: 'places', callback: 'initMap', v: 'weekly'
    });
    return url.href;
}

export async function loadMaps(initialize, onState, timeoutMs = 20000) {
    const controller = new AbortController();
    let state = 'loading';
    let script, visibility, errors;
    const fail = () => {
        if (state === 'unavailable') return;
        state = 'unavailable';
        clearTimeout(timer);
        visibility?.disconnect();
        errors?.disconnect();
        controller.abort();
        script?.remove();
        onState(state);
    };
    let timer = setTimeout(fail, timeoutMs);
    onState(state);
    window.gm_authFailure = fail;
    window.initMap = () => {
        if (state !== 'loading') return;
        state = 'initializing';
        try {
            const map = initialize();
            if (state === 'unavailable') return;
            const panel = document.getElementById('indoreMap');
            // Mobile layouts place Maps below the catalogue. Google may defer tiles
            // until the panel enters the viewport. Only time tile loading while visible.
            if (panel && typeof IntersectionObserver !== 'undefined') {
                clearTimeout(timer);
                visibility = new IntersectionObserver(([entry]) => {
                    clearTimeout(timer);
                    if (entry.isIntersecting && state === 'initializing') timer = setTimeout(fail, timeoutMs);
                });
                visibility.observe(panel);
            }
            if (panel && typeof MutationObserver !== 'undefined') {
                const checkPanel = () => {
                    if (panel.querySelector('.gm-err-container')) fail();
                };
                errors = new MutationObserver(checkPanel);
                errors.observe(panel, {childList:true, subtree:true});
                checkPanel();
            }
            // A script response alone does not prove that the key can display a map.
            google.maps.event.addListenerOnce(map, 'tilesloaded', () => {
                if (state !== 'initializing') return;
                clearTimeout(timer);
                visibility?.disconnect();
                state = 'ready';
                onState(state);
            });
        } catch { fail(); }
    };
    try {
        const res = await fetch('/api/config', {
            cache: 'no-store', credentials: 'omit', redirect: 'error', signal: controller.signal
        });
        if (!res.ok) return fail();
        const {mapsBrowserKey} = await res.json();
        if (state !== 'loading') return;
        script = document.createElement('script');
        script.async = true;
        script.referrerPolicy = 'strict-origin-when-cross-origin';
        script.onerror = fail;
        script.src = mapsScriptUrl(mapsBrowserKey);
        document.head.appendChild(script);
    } catch { fail(); }
}
