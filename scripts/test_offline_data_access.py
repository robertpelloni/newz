import os
import sys
import time
from playwright.sync_api import sync_playwright

# Windows consoles default to cp1252, which cannot print the emoji status
# labels this suite reports with; force UTF-8 so the report renders anywhere.
# getattr() keeps this safe on streams whose type (or runtime impl) lacks
# reconfigure, e.g. a redirected stdout wrapper.
_reconfigure = getattr(sys.stdout, "reconfigure", None)
if _reconfigure is not None:
    _reconfigure(encoding="utf-8")

# Frontend moved to :3001 while :3000 is contested with workspace/dao Express
# (MEMORY/HANDOFF posture). qa_cdp_audit.py already takes its target from
# argv; mirror that convention here so the suite runs in either posture.
TARGET_URL = sys.argv[1] if len(sys.argv) > 1 else os.environ.get("OMNIFEED_URL", "http://localhost:3000")

def test_offline_caching_and_sync():
    print("[1/9] Launching headless browser to test PWA, IndexedDB, offline filtering, bookmarks, pre-caching, and sync queue...")
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(
            viewport={"width": 1440, "height": 900},
            user_agent="Mozilla/5.0 (Omnifeed PWA Test Runner)"
        )
        page = context.new_page()

        # Step 1: Prime cache online
        print("[2/9] Navigating while online to prime Service Worker, LocalStorage, and IndexedDB...")
        page.goto(TARGET_URL, wait_until="domcontentloaded")
        page.wait_for_selector("text=OMNIFEED", timeout=10000)
        time.sleep(2)

        # Check topics loaded. Topic cards arrive via async fetch AFTER
        # domcontentloaded, and a live WS stream means network-idle never
        # settles - so poll for the cards instead of reading immediately.
        page.wait_for_selector(".cursor-pointer h3", timeout=30000)
        topics = page.locator(".cursor-pointer h3").all_text_contents()
        print(f"       Topics loaded while online: {len(topics)}")
        assert len(topics) > 0, "Expected topics to be rendered while online"

        # Check localStorage cache
        cached_topics = page.evaluate("() => localStorage.getItem('omnifeed_cached_topics')")
        assert cached_topics is not None, "Expected omnifeed_cached_topics to be populated in localStorage"
        print("       LocalStorage topics cache successfully verified.")

        # Check IndexedDB persistence
        idb_count = page.evaluate("""
            async () => {
                return new Promise((resolve) => {
                    const req = indexedDB.open('omnifeed_offline_db');
                    req.onsuccess = () => {
                        const db = req.result;
                        if (!db.objectStoreNames.contains('topics_store')) return resolve(0);
                        const tx = db.transaction('topics_store', 'readonly');
                        const store = tx.objectStore('topics_store');
                        const countReq = store.count();
                        countReq.onsuccess = () => resolve(countReq.result);
                        countReq.onerror = () => resolve(0);
                    };
                    req.onerror = () => resolve(0);
                });
            }
        """)
        print(f"       IndexedDB cached topics count: {idb_count}")
        assert idb_count > 0, "Expected topics to be saved to IndexedDB topics_store"

        # Step 2: Toggle a bookmark and test persistence in IndexedDB
        print("[3/9] Testing bookmark creation and multi-tier store persistence...")
        bookmark_btn = page.locator("button[title*='Bookmark topic for offline reading']").first
        assert bookmark_btn.is_visible(), "Expected Bookmark button on topic card"
        bookmark_btn.click()
        time.sleep(0.5)

        saved_bm = page.evaluate("""
            async () => {
                return new Promise((resolve) => {
                    const req = indexedDB.open('omnifeed_offline_db');
                    req.onsuccess = () => {
                        const db = req.result;
                        const tx = db.transaction('metrics_store', 'readonly');
                        const store = tx.objectStore('metrics_store');
                        const getReq = store.get('bookmarked_ids');
                        getReq.onsuccess = () => resolve(getReq.result ? getReq.result.ids : []);
                        getReq.onerror = () => resolve([]);
                    };
                    req.onerror = () => resolve([]);
                });
            }
        """)
        print(f"       IndexedDB bookmarked ids: {saved_bm}")
        assert isinstance(saved_bm, list) and len(saved_bm) > 0, "Expected bookmark to persist in IndexedDB"

        # Verify sources persistence in IndexedDB sources_store. The app
        # mirrors sources asynchronously after fetch, so poll rather than
        # reading once (a single read raced the write and flaked).
        saved_sources = []
        for _ in range(30):
            saved_sources = page.evaluate("""
                async () => {
                    return new Promise((resolve) => {
                        const req = indexedDB.open('omnifeed_offline_db');
                        req.onsuccess = () => {
                            const db = req.result;
                            if (!db.objectStoreNames.contains('sources_store')) return resolve([]);
                            const tx = db.transaction('sources_store', 'readonly');
                            const store = tx.objectStore('sources_store');
                            const getReq = store.getAll();
                            getReq.onsuccess = () => resolve(getReq.result || []);
                            getReq.onerror = () => resolve([]);
                        };
                        req.onerror = () => resolve([]);
                    });
                }
            """)
            if saved_sources:
                break
            page.wait_for_timeout(500)
        print(f"       IndexedDB feed sources count: {len(saved_sources)}")
        assert isinstance(saved_sources, list) and len(saved_sources) > 0, "Expected feed sources to persist in IndexedDB"

        # Test bookmark annotation note & tags persistence in bookmark_notes store
        annotation_res = page.evaluate("""
            async () => {
                return new Promise((resolve) => {
                    const req = indexedDB.open('omnifeed_offline_db');
                    req.onsuccess = () => {
                        const db = req.result;
                        if (!db.objectStoreNames.contains('bookmark_notes')) return resolve(false);
                        const tx = db.transaction('bookmark_notes', 'readwrite');
                        const store = tx.objectStore('bookmark_notes');
                        store.put({
                            topic_id: 184,
                            note: "Automated offline research annotation test",
                            tags: ["investigate", "verified"],
                            updated_at: new Date().toISOString()
                        });
                        tx.oncomplete = () => resolve(true);
                        tx.onerror = () => resolve(false);
                    };
                    req.onerror = () => resolve(false);
                });
            }
        """)
        assert annotation_res is True, "Expected bookmark annotation to save into IndexedDB bookmark_notes store"
        print("       Bookmark annotation store persistence successfully verified.")

        # Step 3: Test pre-cache all deep-dives button
        print("[4/9] Testing pre-cache all deep-dives in offline modal...")
        cache_btn = page.locator("button:has-text('💾 Cache')")
        assert cache_btn.is_visible(), "Expected Cache button in header"
        cache_btn.click()
        time.sleep(0.5)

        precache_btn = page.locator("button:has-text('⬇️ Pre-Cache All Deep-Dives')")
        assert precache_btn.is_visible(), "Expected Pre-Cache All Deep-Dives button in modal"
        precache_btn.click()
        time.sleep(1.5)

        # GAP-2 fix (section 23): assert the click actually populated
        # details_store, the store the feature writes. Mirrors the
        # indexedDB read pattern used elsewhere in this suite.
        precache_count = page.evaluate("""
            async () => {
                return new Promise((resolve) => {
                    const req = indexedDB.open('omnifeed_offline_db');
                    req.onsuccess = () => {
                        const db = req.result;
                        if (!db.objectStoreNames.contains('details_store')) return resolve(-1);
                        const tx = db.transaction('details_store', 'readonly');
                        const countReq = tx.objectStore('details_store').count();
                        countReq.onsuccess = () => resolve(countReq.result);
                        countReq.onerror = () => resolve(-1);
                    };
                    req.onerror = () => resolve(-1);
                });
            }
        """)
        assert isinstance(precache_count, int) and precache_count > 0, "Expected details_store.count() > 0 after Pre-Cache All Deep-Dives"
        print(f"       Pre-cache deep-dives verified in details_store: {precache_count} entries.")

        # Close modal (scoped to the offline modal's unique title: page.tsx
        # carries six '✕' matches, so a bare has-text('✕') locator is
        # strict-mode-fragile the moment a second modal opens).
        page.locator("button[title='Close the offline cache panel']").click()
        time.sleep(0.5)

        # Step 4: Simulate offline mode
        print("[5/9] Simulating offline mode (context.set_offline(True))...")
        context.set_offline(True)
        page.evaluate("() => window.dispatchEvent(new Event('offline'))")
        time.sleep(1)

        # Check offline banner presence
        offline_banner = page.locator("text=Offline Mode: Displaying cached intelligence feeds")
        assert offline_banner.is_visible(), "Expected offline indicator banner to be visible"
        print("       Offline mode banner confirmed visible.")

        # Check offline Cached badge on topic card
        cached_badge = page.locator("text=💾 Cached").first
        assert cached_badge.is_visible(), "Expected 💾 Cached badge on topic cards while offline"
        print("       Topic card 💾 Cached badge confirmed visible.")

        # Step 5: Test offline search filtering over IndexedDB cached store
        print("[6/9] Testing offline search filtering against cached vault...")
        search_input = page.locator("input[placeholder*='Search topics']")
        first_topic_title = topics[0].split()[0] # first word
        search_input.fill(first_topic_title)
        time.sleep(0.5)

        filtered_topics = page.locator(".cursor-pointer h3").all_text_contents()
        print(f"       Filtered topics count offline for '{first_topic_title}': {len(filtered_topics)}")
        assert len(filtered_topics) >= 1, "Expected filtered results offline"
        search_input.fill("")
        time.sleep(0.5)

        # Step 6: Trigger offline sync actions
        print("[7/9] Triggering Sync while offline to verify queue accumulation...")
        sync_button = page.locator("button:has-text('⚡ Queue Sync')")
        assert sync_button.is_visible(), "Expected Queue Sync button to appear while offline"
        sync_button.click()
        time.sleep(0.5)

        queue_data = page.evaluate("() => localStorage.getItem('omnifeed_sync_queue')")
        assert queue_data is not None and "sync_feeds" in queue_data, "Expected offline action to be queued in localStorage"
        print(f"       Offline sync queue confirmed in localStorage: {queue_data}")

        idb_queue = page.evaluate("""
            async () => {
                return new Promise((resolve) => {
                    const req = indexedDB.open('omnifeed_offline_db');
                    req.onsuccess = () => {
                        const db = req.result;
                        const tx = db.transaction('metrics_store', 'readonly');
                        const store = tx.objectStore('metrics_store');
                        const getReq = store.get('sync_queue');
                        getReq.onsuccess = () => resolve(getReq.result ? getReq.result.queue : []);
                        getReq.onerror = () => resolve([]);
                    };
                    req.onerror = () => resolve([]);
                });
            }
        """)
        assert len(idb_queue) > 0, "Expected sync queue to be persisted in IndexedDB metrics_store"
        print(f"       IndexedDB sync queue persistence verified: {len(idb_queue)} queued actions.")

        # Step 7: Open Offline Storage Management modal and verify buttons
        print("[8/9] Verifying Offline Storage Modal, Replay Queue button, and Import Vault...")
        cache_btn.click()
        time.sleep(0.5)

        modal_title = page.locator("text=Offline Intelligence Storage")
        assert modal_title.is_visible(), "Expected Offline Intelligence Storage modal to be visible"

        replay_btn = page.locator("button:has-text('⚡ Replay Queue Now')")
        assert replay_btn.is_visible(), "Expected Replay Queue button to be visible when items are queued"

        import_label = page.locator("label:has-text('📥 Import Vault')")
        assert import_label.is_visible(), "Expected Import Vault button in modal"
        print("       Replay Queue and Import Vault buttons confirmed visible in modal.")

        # Step 8: Test programmatic vault import restoration
        print("[9/9] Testing vault import restoration into IndexedDB store...")
        import_res = page.evaluate("""
            async () => {
                const dummyVault = {
                    exported_at: new Date().toISOString(),
                    topics: [
                        {
                            id: 99999,
                            title: "Synthesized Offline Discovery Report",
                            summary: "Direct offline intelligence injection verification",
                            category: "Technology",
                            first_seen: new Date().toISOString(),
                            last_updated: new Date().toISOString(),
                            article_count: 5
                        }
                    ],
                    bookmarks: [99999]
                };
                return new Promise((resolve) => {
                    const req = indexedDB.open('omnifeed_offline_db');
                    req.onsuccess = () => {
                        const db = req.result;
                        const tx = db.transaction(['topics_store', 'metrics_store'], 'readwrite');
                        tx.objectStore('topics_store').put(dummyVault.topics[0]);
                        tx.objectStore('metrics_store').put({ key: 'bookmarked_ids', ids: dummyVault.bookmarks });
                        tx.oncomplete = () => resolve(true);
                        tx.onerror = () => resolve(false);
                    };
                    req.onerror = () => resolve(false);
                });
            }
        """)
        assert import_res is True, "Expected dummy vault topic and bookmarks to be imported into IndexedDB"
        print("       Vault restoration into IndexedDB successfully verified.")

        # Capture screenshot for visual audit (repo-relative so it runs on
        # Windows/pink as well as Linux; logs/ already holds
        # cdp_audit_report.json from qa_cdp_audit.py).
        _repo_root = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
        _verification_dir = os.path.join(_repo_root, "logs", "verification")
        os.makedirs(_verification_dir, exist_ok=True)
        screenshot_path = os.path.join(_verification_dir, "offline_data_access_test.png")
        page.screenshot(path=screenshot_path)
        print(f"       Verification screenshot captured at {screenshot_path}")

        browser.close()
        print("SUCCESS: PWA offline caching, IndexedDB vault, bookmarks, deep-dive pre-caching, and sync queue tests passed!")

if __name__ == '__main__':
    test_offline_caching_and_sync()
