import { doc, setDoc, getDoc } from "https://www.gstatic.com/firebasejs/9.6.1/firebase-firestore.js";
import { initTrainingGuide } from "./trainingGuide.js?v=99";

export const initRoutines = (app, db, auth, elements) => {
    console.log("Routines Module Initialized");

    // Elements
    const modal = document.getElementById('modal-routines');
    const btnOpen = document.getElementById('btn-open-routines');
    const btnClose = document.getElementById('close-routines-modal');
    const listView = document.getElementById('routines-list-view');
    const createView = document.getElementById('create-routine-view');
    const btnNew = document.getElementById('btn-new-routine');
    const btnSave = document.getElementById('btn-save-routine');
    const btnCancelCreate = document.getElementById('btn-cancel-create');
    const listContainer = document.getElementById('saved-routines-list');
    const selectionList = document.getElementById('exercise-selection-list');
    const nameInput = document.getElementById('new-routine-name');
    const createViewTitle = document.getElementById('create-routine-title');

    const widget = document.getElementById('routine-widget');
    const activeName = document.getElementById('active-routine-name');
    const checklist = document.getElementById('routine-checklist');
    const btnQuit = document.getElementById('btn-quit-routine');

    // State
    let activeRoutine = null;
    let localRoutines = [];
    let editingRoutineId = null; // null = creating new, id = editing existing

    // Load initial local routines from storage
    const storedRoutines = localStorage.getItem('gymRoutines');
    if (storedRoutines) {
        try {
            localRoutines = JSON.parse(storedRoutines);
        } catch (e) {
            console.error("Failed to parse local gymRoutines:", e);
        }
    }

    // --- MODAL CONTROLS & SCROLL LOCK ---
    const openModal = () => { 
        modal.classList.remove('hidden'); 
        document.documentElement.classList.add('no-scroll');
        document.body.classList.add('no-scroll');
        const overlay = document.getElementById('guide-generating-overlay');
        const form = document.getElementById('guide-setup-form');
        if (overlay && (!form || !form.classList.contains('is-generating'))) {
            overlay.classList.add('hidden');
        }
        if (trainingGuideModule && trainingGuideModule.renderGuideView) {
            trainingGuideModule.renderGuideView();
        }
    };

    const closeModal = () => { 
        modal.classList.add('hidden'); 
        document.documentElement.classList.remove('no-scroll');
        document.body.classList.remove('no-scroll');
        const overlay = document.getElementById('guide-generating-overlay');
        if (overlay) {
            overlay.classList.add('hidden');
        }
    };

    // Listeners
    if (btnOpen) btnOpen.addEventListener('click', openModal);
    if (btnClose) btnClose.addEventListener('click', closeModal);

    // Close on clicking backdrop
    modal.addEventListener('click', (e) => {
        if (e.target === modal) {
            closeModal();
        }
    });

    // Close on Escape key
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && !modal.classList.contains('hidden')) {
            closeModal();
        }
    });

    // Prevent background scrolling while over modal backdrop
    const handleModalWheel = (e) => {
        const activeTab = modal.querySelector('.routine-tab-page:not(.hidden)');
        if (activeTab && e.target.closest('.modal-content') && !e.target.closest('.routine-tab-page')) {
            activeTab.scrollTop += e.deltaY;
            e.preventDefault();
        } else if (!e.target.closest('.modal-content')) {
            e.preventDefault();
        }
    };
    const handleModalTouch = (e) => {
        if (!e.target.closest('.modal-content')) {
            e.preventDefault();
        }
    };
    modal.addEventListener('wheel', handleModalWheel, { passive: false });
    modal.addEventListener('touchmove', handleModalTouch, { passive: false });
    const btnBack = document.getElementById('btn-routine-back');
    if (btnBack) btnBack.addEventListener('click', () => {
        const searchRow = document.getElementById('create-routine-search-row');
        if (searchRow) searchRow.classList.remove('custom-mode-active');
        createView.classList.add('hidden');
        listView.classList.remove('hidden');
        editingRoutineId = null;
    });

    if (btnNew) btnNew.addEventListener('click', () => {
        editingRoutineId = null;
        if (createViewTitle) createViewTitle.textContent = 'Create Routine';
        btnSave.textContent = 'Save Routine';
        nameInput.value = '';
        const searchRow = document.getElementById('create-routine-search-row');
        if (searchRow) searchRow.classList.remove('custom-mode-active');
        listView.classList.add('hidden');
        createView.classList.remove('hidden');
        populateExerciseSelection([]);
    });
    if (btnCancelCreate) btnCancelCreate.addEventListener('click', () => {
        const searchRow = document.getElementById('create-routine-search-row');
        if (searchRow) searchRow.classList.remove('custom-mode-active');
        createView.classList.add('hidden');
        listView.classList.remove('hidden');
        editingRoutineId = null;
    });

    if (btnQuit) btnQuit.addEventListener('click', () => {
        widget.classList.add('hidden');
        activeRoutine = null;
    });

    // Helper: Map optgroup label to general muscle category
    const mapCategory = (label) => {
        const l = (label || '').toLowerCase();
        if (l.includes('chest')) return 'chest';
        if (l.includes('back')) return 'back';
        if (l.includes('shoulder')) return 'shoulder';
        if (l.includes('leg') || l.includes('calv') || l.includes('quad') || l.includes('ham') || l.includes('glute')) return 'legs';
        if (l.includes('bicep') || l.includes('tricep') || l.includes('arm')) return 'arms';
        if (l.includes('core') || l.includes('ab')) return 'core';
        return 'other';
    };

    // Helper: Populate Exercises from DOM Select
    // preSelected = array of exercise names to pre-check (for edit mode)
    const populateExerciseSelection = (preSelected = []) => {
        selectionList.innerHTML = '';

        const searchInput = document.getElementById('routine-exercise-search');
        const btnClearSearch = document.getElementById('btn-clear-routine-search');
        const chips = document.querySelectorAll('.routine-cat-chip');
        const badge = document.getElementById('routine-selected-count');
        const btnAddCustom = document.getElementById('btn-add-routine-custom-exercise');

        const searchRow = document.getElementById('create-routine-search-row');
        const customWrap = document.getElementById('routine-custom-wrap');
        const customInput = document.getElementById('routine-custom-exercise-inline');
        const customActiveBtns = document.getElementById('custom-input-active-btns');
        const btnConfirmCustom = document.getElementById('btn-confirm-custom-exercise');
        const btnCancelCustom = document.getElementById('btn-cancel-custom-exercise');

        // Reset custom input mode state on populate
        if (searchRow) searchRow.classList.remove('custom-mode-active');
        if (customWrap) customWrap.classList.add('hidden');
        if (customActiveBtns) customActiveBtns.classList.add('hidden');
        if (customInput) customInput.value = '';

        const openCustomMode = (prefill = '') => {
            if (!searchRow) return;
            searchRow.classList.add('custom-mode-active');
            if (customWrap) customWrap.classList.remove('hidden');
            if (customActiveBtns) customActiveBtns.classList.remove('hidden');

            const val = prefill || (searchInput ? searchInput.value.trim() : '');
            if (customInput) {
                customInput.value = val;
                setTimeout(() => {
                    customInput.focus();
                    if (val) {
                        customInput.select();
                    }
                }, 60);
            }
        };

        const closeCustomMode = () => {
            if (!searchRow) return;
            searchRow.classList.remove('custom-mode-active');
            if (customActiveBtns) customActiveBtns.classList.add('hidden');
            setTimeout(() => {
                if (!searchRow.classList.contains('custom-mode-active') && customWrap) {
                    customWrap.classList.add('hidden');
                }
            }, 280);
            if (customInput) customInput.value = '';
        };

        const submitCustomExercise = () => {
            const val = customInput ? customInput.value.trim() : '';
            if (!val) {
                if (customInput) {
                    customInput.focus();
                    customInput.style.borderColor = '#ef4444';
                    setTimeout(() => {
                        if (customInput) customInput.style.borderColor = '#f59e0b';
                    }, 600);
                }
                return;
            }

            addCustomExercise(val);
            closeCustomMode();

            if (searchInput) {
                searchInput.value = '';
                currentSearch = '';
                if (btnClearSearch) btnClearSearch.classList.add('hidden');
            }
            filterItems();
        };

        let currentSearch = '';
        let currentCategory = 'all';

        // Reset category chips UI to 'all'
        chips.forEach(c => c.classList.toggle('active', (c.dataset.category || 'all') === 'all'));

        // Update selected count helper
        const updateCount = () => {
            const count = selectionList.querySelectorAll('input:checked').length;
            if (badge) badge.textContent = `${count} selected`;
            if (btnSave) {
                const label = editingRoutineId !== null ? 'Update Routine' : 'Save Routine';
                btnSave.innerHTML = `<i class="ri-check-line"></i> ${label}${count > 0 ? ` (${count})` : ''}`;
            }
        };

        // Filter items based on active category & search
        const filterItems = () => {
            const rawQ = (searchInput ? searchInput.value : currentSearch) || '';
            const q = rawQ.toLowerCase().trim();
            const searchTokens = q.split(/\s+/).filter(Boolean);
            let totalVisible = 0;
            let totalInCategory = 0;

            selectionList.querySelectorAll('.selection-item').forEach(item => {
                const searchable = (item.dataset.searchable || item.dataset.name || '').toLowerCase();
                const catGroup = item.dataset.catGroup || '';
                const isCustom = item.dataset.isCustom === 'true';

                // Strictly evaluate category match
                const catMatch = currentCategory === 'all'
                    ? true
                    : currentCategory === 'custom'
                        ? isCustom
                        : (catGroup === currentCategory ||
                           (currentCategory === 'shoulder' && catGroup === 'shoulders') ||
                           (currentCategory === 'shoulders' && catGroup === 'shoulder'));

                if (catMatch) totalInCategory++;

                // Match all search tokens against exercise searchable text
                const nameMatch = searchTokens.length === 0 || searchTokens.every(term => searchable.includes(term));
                const visible = nameMatch && catMatch;

                if (visible) {
                    item.style.removeProperty('display');
                    item.classList.remove('hidden');
                    totalVisible++;
                } else {
                    item.style.setProperty('display', 'none', 'important');
                    item.classList.add('hidden');
                }
            });

            // Group labels visibility
            selectionList.querySelectorAll('.routine-group-label').forEach(lbl => {
                let next = lbl.nextElementSibling;
                let hasVisible = false;
                while (next && !next.classList.contains('routine-group-label') && !next.classList.contains('routine-no-match')) {
                    if (next.classList.contains('selection-item') && !next.classList.contains('hidden') && next.style.display !== 'none') {
                        hasVisible = true;
                    }
                    next = next.nextElementSibling;
                }
                if (hasVisible) {
                    lbl.style.removeProperty('display');
                    lbl.classList.remove('hidden');
                } else {
                    lbl.style.setProperty('display', 'none', 'important');
                    lbl.classList.add('hidden');
                }
            });

            // Empty state handling
            let noMatchEl = selectionList.querySelector('.routine-no-match');
            if (totalVisible === 0) {
                if (!noMatchEl) {
                    noMatchEl = document.createElement('div');
                    noMatchEl.className = 'routine-no-match';
                    selectionList.appendChild(noMatchEl);
                }

                const catNames = {
                    all: 'All',
                    chest: 'Chest',
                    back: 'Back',
                    shoulder: 'Shoulders',
                    shoulders: 'Shoulders',
                    legs: 'Legs',
                    arms: 'Arms',
                    core: 'Core',
                    custom: 'Custom'
                };
                const catDisplay = catNames[currentCategory] || currentCategory;

                if (currentCategory === 'custom' && totalInCategory === 0 && !q) {
                    noMatchEl.innerHTML = `
                        <i class="ri-folder-add-line" style="font-size: 1.6rem; opacity: 0.6; color: var(--accent-start, #f59e0b);"></i>
                        <span>No custom exercises created yet</span>
                        <button type="button" class="btn-inline-add-custom" id="btn-inline-add-custom">+ Create Custom Exercise</button>
                    `;
                } else if (q && currentCategory !== 'all') {
                    noMatchEl.innerHTML = `
                        <i class="ri-search-line" style="font-size: 1.4rem; opacity: 0.6;"></i>
                        <span>No exercises found for "${rawQ}" in ${catDisplay}</span>
                        <div style="display: flex; gap: 8px; flex-wrap: wrap; justify-content: center; margin-top: 6px;">
                            <button type="button" class="btn-inline-add-custom" id="btn-search-all-cat">Search All Categories</button>
                            <button type="button" class="btn-inline-add-custom" id="btn-inline-add-custom">+ Add "${rawQ}" as Custom</button>
                        </div>
                    `;
                    const btnSearchAll = noMatchEl.querySelector('#btn-search-all-cat');
                    if (btnSearchAll) {
                        btnSearchAll.addEventListener('click', () => {
                            currentCategory = 'all';
                            chips.forEach(c => c.classList.toggle('active', c.dataset.category === 'all'));
                            if (searchInput) {
                                searchInput.value = rawQ;
                                currentSearch = rawQ;
                                if (btnClearSearch) btnClearSearch.classList.remove('hidden');
                            }
                            filterItems();
                        });
                    }
                } else {
                    noMatchEl.innerHTML = `
                        <i class="ri-search-line" style="font-size: 1.4rem; opacity: 0.6;"></i>
                        <span>No exercises found${q ? ` for "${rawQ}"` : ''}</span>
                        ${q ? `<button type="button" class="btn-inline-add-custom" id="btn-inline-add-custom">+ Add "${rawQ}" as Custom</button>` : ''}
                    `;
                }

                const inlineBtn = noMatchEl.querySelector('#btn-inline-add-custom');
                if (inlineBtn) {
                    inlineBtn.addEventListener('click', () => {
                        openCustomMode(q ? rawQ : '');
                    });
                }
            } else if (noMatchEl) {
                noMatchEl.remove();
            }
        };

        // Add Custom Exercise helper
        const addCustomExercise = (val) => {
            val = (val || '').trim();
            if (!val) return;

            let customGrp = selectionList.querySelector('.custom-group-label');
            if (!customGrp) {
                customGrp = document.createElement('div');
                customGrp.className = 'routine-group-label custom-group-label';
                customGrp.dataset.category = 'custom';
                customGrp.dataset.catGroup = 'custom';
                customGrp.innerHTML = `<span>Custom</span><span class="routine-group-count">Custom</span>`;
                selectionList.appendChild(customGrp);
            }

            const mask = document.createElement('label');
            mask.className = 'selection-item custom-item selected';
            mask.dataset.name = val.toLowerCase();
            mask.dataset.category = 'custom';
            mask.dataset.catGroup = 'custom';
            mask.dataset.isCustom = 'true';
            mask.dataset.searchable = (val + ' custom other').toLowerCase();
            mask.innerHTML = `
                <div class="selection-item-left">
                    <span class="selection-checkbox-indicator">
                        <input type="checkbox" value="${val}" checked>
                        <i class="ri-check-line"></i>
                    </span>
                    <span class="selection-item-name">${val}</span>
                </div>
                <span class="selection-item-badge">Custom</span>
            `;
            mask.querySelector('input').addEventListener('change', (e) => {
                mask.classList.toggle('selected', e.target.checked);
                updateCount();
            });

            selectionList.appendChild(mask);

            if (searchInput) {
                searchInput.value = '';
                currentSearch = '';
                if (btnClearSearch) btnClearSearch.classList.add('hidden');
            }

            if (currentCategory !== 'all' && currentCategory !== 'custom') {
                setCategory('all');
            } else {
                filterItems();
            }
            updateCount();
            mask.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        };

        const setCategory = (cat) => {
            currentCategory = cat;
            chips.forEach(c => c.classList.toggle('active', c.dataset.category === cat));
            // Switching categories clears search so category is cleanly displayed
            if (searchInput) {
                searchInput.value = '';
                currentSearch = '';
                if (btnClearSearch) btnClearSearch.classList.add('hidden');
            }
            filterItems();
            if (selectionList) {
                selectionList.scrollTop = 0;
            }
        };

        // Hook up Search Input & Clear Button
        const handleSearchChange = () => {
            currentSearch = searchInput ? searchInput.value : '';
            if (btnClearSearch) {
                btnClearSearch.classList.toggle('hidden', !currentSearch);
            }
            if (currentSearch.trim().length > 0 && currentCategory !== 'all') {
                currentCategory = 'all';
                chips.forEach(c => c.classList.toggle('active', (c.dataset.category || 'all') === 'all'));
            }
            filterItems();
        };

        if (searchInput) {
            searchInput.value = '';
            currentSearch = '';
            if (btnClearSearch) btnClearSearch.classList.add('hidden');

            ['input', 'keyup', 'change', 'search'].forEach(evt => {
                searchInput.addEventListener(evt, handleSearchChange);
            });
            searchInput.oninput = handleSearchChange;
            searchInput.onkeyup = handleSearchChange;
            searchInput.onchange = handleSearchChange;
            searchInput.onsearch = handleSearchChange;
        }

        if (btnClearSearch) {
            btnClearSearch.onclick = () => {
                if (searchInput) {
                    searchInput.value = '';
                    searchInput.focus();
                }
                currentSearch = '';
                btnClearSearch.classList.add('hidden');
                filterItems();
            };
        }

        // Hook up Category Chips via individual click and container delegation
        chips.forEach(chip => {
            chip.onclick = (e) => {
                e.stopPropagation();
                setCategory(chip.dataset.category || 'all');
            };
        });

        const chipsContainer = document.getElementById('routine-category-chips');
        if (chipsContainer) {
            chipsContainer.onclick = (e) => {
                const chip = e.target.closest('.routine-cat-chip');
                if (chip) {
                    setCategory(chip.dataset.category || 'all');
                }
            };
        }

        // Hook up Custom Exercise Sliding Input Actions
        if (btnAddCustom) {
            btnAddCustom.onclick = (e) => {
                e.preventDefault();
                openCustomMode();
            };
        }

        if (btnConfirmCustom) {
            btnConfirmCustom.onclick = (e) => {
                e.preventDefault();
                submitCustomExercise();
            };
        }

        if (btnCancelCustom) {
            btnCancelCustom.onclick = (e) => {
                e.preventDefault();
                closeCustomMode();
            };
        }

        if (customInput) {
            customInput.onkeydown = (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    submitCustomExercise();
                } else if (e.key === 'Escape') {
                    e.preventDefault();
                    closeCustomMode();
                }
            };
        }

        // Build list from exercise-select
        const select = document.getElementById('exercise-select');
        if (!select) return;

        const standardExercises = new Set();

        Array.from(select.querySelectorAll('optgroup')).forEach(group => {
            const options = Array.from(group.querySelectorAll('option'));
            if (!options.length) return;

            const catGroup = mapCategory(group.label);

            const grpLabel = document.createElement('div');
            grpLabel.className = 'routine-group-label';
            grpLabel.dataset.category = group.label.toLowerCase();
            grpLabel.dataset.catGroup = catGroup;
            grpLabel.innerHTML = `<span>${group.label}</span><span class="routine-group-count">${options.length}</span>`;
            selectionList.appendChild(grpLabel);

            options.forEach(opt => {
                standardExercises.add(opt.value);
                const isChecked = preSelected.includes(opt.value);

                let extraAliases = '';
                const lowerOpt = opt.textContent.toLowerCase();
                if (catGroup === 'shoulder') {
                    extraAliases += ' shoulders delts deltoid ';
                    if (lowerOpt.includes('press')) {
                        extraAliases += ' shoulder press overhead press military press ';
                    }
                    if (lowerOpt.includes('raise')) {
                        extraAliases += ' shoulder raise lateral raise ';
                    }
                }
                if (catGroup === 'chest') {
                    extraAliases += ' chest pecs ';
                    if (lowerOpt.includes('press') || lowerOpt.includes('bench')) {
                        extraAliases += ' chest press bench press ';
                    }
                }
                if (catGroup === 'back') {
                    extraAliases += ' back lats ';
                    if (lowerOpt.includes('pulldown') || lowerOpt.includes('pull up') || lowerOpt.includes('chin up')) {
                        extraAliases += ' lat pull vertical pull ';
                    }
                    if (lowerOpt.includes('row')) {
                        extraAliases += ' horizontal pull rowing ';
                    }
                    if (lowerOpt.includes('deadlift')) {
                        extraAliases += ' rdl posterior chain ';
                    }
                }
                if (catGroup === 'legs') {
                    extraAliases += ' leg legs ';
                    if (lowerOpt.includes('squat') || lowerOpt.includes('press') || lowerOpt.includes('lunge')) {
                        extraAliases += ' quads ';
                    }
                    if (lowerOpt.includes('curl') || lowerOpt.includes('deadlift') || lowerOpt.includes('glute') || lowerOpt.includes('thrust')) {
                        extraAliases += ' hamstrings glutes ';
                    }
                    if (lowerOpt.includes('calf') || lowerOpt.includes('calv')) {
                        extraAliases += ' calves ';
                    }
                }
                if (catGroup === 'arms') {
                    extraAliases += ' arm arms ';
                    if (lowerOpt.includes('bicep') || lowerOpt.includes('curl')) {
                        extraAliases += ' biceps ';
                    }
                    if (lowerOpt.includes('tricep') || lowerOpt.includes('pushdown') || lowerOpt.includes('skull')) {
                        extraAliases += ' triceps ';
                    }
                }
                if (catGroup === 'core') {
                    extraAliases += ' abs core abdominal stomach ';
                }

                const mask = document.createElement('label');
                mask.className = `selection-item ${isChecked ? 'selected' : ''}`;
                mask.dataset.name = lowerOpt;
                mask.dataset.category = group.label.toLowerCase();
                mask.dataset.catGroup = catGroup;
                mask.dataset.isCustom = 'false';
                mask.dataset.searchable = `${lowerOpt} ${group.label.toLowerCase()} ${catGroup} ${extraAliases}`.trim();
                mask.innerHTML = `
                    <div class="selection-item-left">
                        <span class="selection-checkbox-indicator">
                            <input type="checkbox" value="${opt.value}" ${isChecked ? 'checked' : ''}>
                            <i class="ri-check-line"></i>
                        </span>
                        <span class="selection-item-name">${opt.textContent}</span>
                    </div>
                    <span class="selection-item-badge">${group.label}</span>
                `;

                mask.querySelector('input').addEventListener('change', (e) => {
                    mask.classList.toggle('selected', e.target.checked);
                    updateCount();
                });

                selectionList.appendChild(mask);
            });
        });

        // Custom exercises from preSelected
        const customExercises = preSelected.filter(ex => !standardExercises.has(ex));
        if (customExercises.length > 0) {
            const customGrp = document.createElement('div');
            customGrp.className = 'routine-group-label custom-group-label';
            customGrp.dataset.category = 'custom';
            customGrp.dataset.catGroup = 'custom';
            customGrp.innerHTML = `<span>Custom</span><span class="routine-group-count">${customExercises.length}</span>`;
            selectionList.appendChild(customGrp);

            customExercises.forEach(ex => {
                const mask = document.createElement('label');
                mask.className = 'selection-item custom-item selected';
                mask.dataset.name = ex.toLowerCase();
                mask.dataset.category = 'custom';
                mask.dataset.catGroup = 'custom';
                mask.dataset.isCustom = 'true';
                mask.dataset.searchable = (ex + ' custom other').toLowerCase();
                mask.innerHTML = `
                    <div class="selection-item-left">
                        <span class="selection-checkbox-indicator">
                            <input type="checkbox" value="${ex}" checked>
                            <i class="ri-check-line"></i>
                        </span>
                        <span class="selection-item-name">${ex}</span>
                    </div>
                    <span class="selection-item-badge">Custom</span>
                `;

                mask.querySelector('input').addEventListener('change', (e) => {
                    mask.classList.toggle('selected', e.target.checked);
                    updateCount();
                });

                selectionList.appendChild(mask);
            });
        }

        setCategory('all');
        updateCount();
    };

    // --- LOGIC ---
    const loadRoutinesFromServer = async (uid) => {
        if (!uid) return;
        try {
            // First migrate local -> server if needed
            const stored = localStorage.getItem('gymRoutines');
            if (stored) {
                const parsed = JSON.parse(stored);
                localRoutines = parsed; // Optimistically set local
                if (parsed.length > 0) {
                    await setDoc(doc(db, 'userRoutines', uid), { routines: parsed }, { merge: true });
                }
            }

            const docSnap = await getDoc(doc(db, 'userRoutines', uid));
            if (docSnap.exists() && docSnap.data().routines) {
                localRoutines = docSnap.data().routines;
                localStorage.setItem('gymRoutines', JSON.stringify(localRoutines)); // Keep backup
            }
        } catch (e) {
            console.error("Failed to load routines from server, falling back to local:", e);
            const stored = localStorage.getItem('gymRoutines');
            if (stored) localRoutines = JSON.parse(stored);
        }
        if (trainingGuideModule && trainingGuideModule.loadTrainingPlanFromServer) {
            await trainingGuideModule.loadTrainingPlanFromServer(uid);
        }
        renderList();
    };

    const saveRoutineToServer = async () => {
        renderList();
        if (auth.currentUser) {
            try {
                await setDoc(doc(db, 'userRoutines', auth.currentUser.uid), { routines: localRoutines }, { merge: true });
                localStorage.setItem('gymRoutines', JSON.stringify(localRoutines)); // Keep local sync as backup
            } catch (e) {
                console.error("Failed to save routine:", e);
                // Fallback to local storage if Firestore rules block it or offline
                localStorage.setItem('gymRoutines', JSON.stringify(localRoutines));
            }
        } else {
            // Not logged in fallback
            localStorage.setItem('gymRoutines', JSON.stringify(localRoutines));
        }
    };

    const renderList = () => {
        listContainer.innerHTML = '';
        if (localRoutines.length === 0) {
            listContainer.innerHTML = `
                <div class="routine-empty-state">
                    <i class="ri-folder-open-line" style="font-size: 2.2rem; color: var(--accent-start, #ff8008); margin-bottom: 8px;"></i>
                    <strong style="color: var(--text, #fff); font-size: 0.95rem; margin-bottom: 4px;">No Saved Routines Yet</strong>
                    <span style="font-size: 0.8rem; color: var(--text-light, #94a3b8); max-width: 280px; text-align: center;">Create a custom routine below or generate a full workout split in the Training Guide.</span>
                </div>
            `;
            return;
        }
        localRoutines.forEach(routine => {
            // AI Program / Multi-Day Split Card (Collapsible)
            if (routine.isProgram || (routine.days && Array.isArray(routine.days))) {
                const totalExercises = routine.days.reduce((acc, d) => acc + (d.exercises ? d.exercises.length : 0), 0);
                const div = document.createElement('div');
                div.className = 'routine-program-card';
                div.innerHTML = `
                    <div class="program-card-header">
                        <div class="program-header-info">
                            <div class="program-badge-row">
                                <span class="program-badge-ai"><i class="ri-sparkling-fill"></i> AI SPLIT</span>
                                <span class="program-badge-days">${routine.days.length} DAYS</span>
                                ${routine.goal ? `<span class="program-badge-goal">${routine.goal.toUpperCase()}</span>` : ''}
                            </div>
                            <h4 class="routine-card-name">${routine.name}</h4>
                            <span class="routine-card-count">
                                <i class="ri-calendar-event-line"></i> ${routine.days.length} Workout Days &bull; ${totalExercises} Exercises
                            </span>
                        </div>
                        <div class="program-header-actions">
                            <button class="btn-delete-routine" data-id="${routine.id}" title="Delete Program">
                                <i class="ri-delete-bin-line"></i>
                            </button>
                            <button class="btn-toggle-program" title="Expand / Collapse Program">
                                <i class="ri-arrow-down-s-line"></i>
                            </button>
                        </div>
                    </div>
                    <div class="program-days-accordion">
                        <div class="program-days-list">
                            ${routine.days.map((day, idx) => {
                                const exList = day.exercises || [];
                                const preview = exList.slice(0, 3).join(', ') + (exList.length > 3 ? ` +${exList.length - 3} more` : '');
                                return `
                                    <div class="program-day-item" data-day-index="${idx}">
                                        <div class="program-day-info">
                                            <div class="program-day-title-row">
                                                <span class="program-day-chip">Day ${idx + 1}</span>
                                                <span class="program-day-name">${day.name}</span>
                                            </div>
                                            <span class="program-day-sub">${exList.length} Exercises &bull; ${preview}</span>
                                        </div>
                                        <button type="button" class="btn-start-program-day" data-day-index="${idx}" title="Start This Workout">
                                            <i class="ri-play-fill"></i> Start
                                        </button>
                                    </div>
                                `;
                            }).join('')}
                        </div>
                    </div>
                `;

                // Toggle accordion on header click (except delete button)
                const toggleBtn = div.querySelector('.btn-toggle-program');
                const toggleAccordion = () => {
                    const isExpanded = div.classList.toggle('expanded');
                    const icon = toggleBtn?.querySelector('i');
                    if (icon) {
                        icon.className = isExpanded ? 'ri-arrow-up-s-line' : 'ri-arrow-down-s-line';
                    }
                };

                div.querySelector('.program-card-header').addEventListener('click', (e) => {
                    if (e.target.closest('.btn-delete-routine')) return;
                    toggleAccordion();
                });

                // Delete Program
                div.querySelector('.btn-delete-routine').addEventListener('click', (e) => {
                    e.stopPropagation();
                    const doDelete = () => {
                        localRoutines = localRoutines.filter(r => r.id !== routine.id);
                        saveRoutineToServer();
                        if (window.showNotification) {
                            window.showNotification(`Program "${routine.name}" deleted.`, "info");
                        }
                    };
                    if (window.showConfirmDialog) {
                        window.showConfirmDialog("Delete Program?", `Are you sure you want to delete "${routine.name}" and all its ${routine.days.length} workout days?`, doDelete);
                    } else {
                        if (confirm(`Delete program "${routine.name}"?`)) doDelete();
                    }
                });

                // Start day workout
                div.querySelectorAll('.program-day-item').forEach(dayElem => {
                    const idx = parseInt(dayElem.getAttribute('data-day-index'));
                    const day = routine.days[idx];
                    if (!day) return;

                    const handleStartDay = (e) => {
                        e.stopPropagation();
                        startRoutine({
                            id: day.id || `${routine.id}_day_${idx}`,
                            name: day.name,
                            exercises: day.exercises || []
                        });
                        closeModal();
                        if (window.showNotification) {
                            window.showNotification(`Workout started: ${day.name}`, "success");
                        }
                    };

                    dayElem.addEventListener('click', handleStartDay);
                    const startBtn = dayElem.querySelector('.btn-start-program-day');
                    if (startBtn) startBtn.addEventListener('click', handleStartDay);
                });

                listContainer.appendChild(div);
                return;
            }

            const div = document.createElement('div');
            div.className = 'routine-card-item';
            div.innerHTML = `
                <div class="routine-card-info">
                    <h4 class="routine-card-name">${routine.name}</h4>
                    <span class="routine-card-count"><i class="ri-list-check-2"></i> ${routine.exercises.length} ${routine.exercises.length === 1 ? 'Exercise' : 'Exercises'}</span>
                </div>
                <div class="routine-card-actions">
                    <button class="btn-edit-routine" data-id="${routine.id}" title="Edit Routine">
                        <i class="ri-pencil-line"></i>
                    </button>
                    <button class="btn-delete-routine" data-id="${routine.id}" title="Delete Routine">
                        <i class="ri-delete-bin-line"></i>
                    </button>
                </div>
            `;

            // Click on name/info area → start routine
            div.querySelector('.routine-card-info').addEventListener('click', () => {
                startRoutine(routine);
                closeModal();
            });

            // Edit button
            div.querySelector('.btn-edit-routine').addEventListener('click', (e) => {
                e.stopPropagation();
                openEditView(routine);
            });

            // Delete button
            div.querySelector('.btn-delete-routine').addEventListener('click', (e) => {
                e.stopPropagation();
                if (window.showConfirmDialog) {
                    window.showConfirmDialog("Delete Routine?", `Are you sure you want to delete "${routine.name}"?`, () => {
                        localRoutines = localRoutines.filter(r => r.id !== routine.id);
                        saveRoutineToServer();
                        // If the deleted routine was being edited, reset the create view
                        if (editingRoutineId === routine.id) {
                            editingRoutineId = null;
                            nameInput.value = '';
                            if (createViewTitle) createViewTitle.textContent = 'Create Routine';
                            btnSave.textContent = 'Save Routine';
                            createView.classList.add('hidden');
                            listView.classList.remove('hidden');
                        }
                    });
                } else {
                    if (confirm(`Delete "${routine.name}"?`)) {
                        localRoutines = localRoutines.filter(r => r.id !== routine.id);
                        saveRoutineToServer();
                        // If the deleted routine was being edited, reset the create view
                        if (editingRoutineId === routine.id) {
                            editingRoutineId = null;
                            nameInput.value = '';
                            if (createViewTitle) createViewTitle.textContent = 'Create Routine';
                            btnSave.textContent = 'Save Routine';
                            createView.classList.add('hidden');
                            listView.classList.remove('hidden');
                        }
                    }
                }
            });

            listContainer.appendChild(div);
        });
    };

    const openEditView = (routine) => {
        editingRoutineId = routine.id;
        if (createViewTitle) createViewTitle.textContent = 'Edit Routine';
        btnSave.textContent = 'Update Routine';
        nameInput.value = routine.name;
        listView.classList.add('hidden');
        createView.classList.remove('hidden');
        populateExerciseSelection(routine.exercises);
    };

    const startRoutine = (routine) => {
        activeRoutine = { ...routine, progress: [] };
        widget.classList.remove('hidden');
        activeName.textContent = routine.name;
        renderChecklist();
    };

    const renderChecklist = () => {
        checklist.innerHTML = '';
        if (!activeRoutine) return;
        activeRoutine.exercises.forEach(ex => {
            const isDone = activeRoutine.progress.includes(ex);
            const tag = document.createElement('div');
            tag.className = `checklist-item ${isDone ? 'done' : ''}`;
            tag.textContent = ex;
            tag.style.cursor = 'pointer';

            tag.addEventListener('click', () => {
                const select = document.getElementById('exercise-select');
                const customInput = document.getElementById('exercise-text');
                const toggleBtn = document.getElementById('toggle-input-btn');
                if (!select) return;

                const exTrimmed = ex.trim().toLowerCase();
                const wrapper = select.parentNode ? select.parentNode.querySelector('.custom-select-wrapper') : null;

                // Find matching standard option (case-insensitive)
                let standardOpt = null;
                for (const opt of select.options) {
                    if (opt.value && opt.value.trim().toLowerCase() === exTrimmed) {
                        standardOpt = opt;
                        break;
                    }
                }

                if (standardOpt) {
                    // Standard exercise: switch off custom input mode if active
                    if (toggleBtn && toggleBtn.classList.contains('active')) {
                        toggleBtn.click();
                    } else if (customInput && !customInput.classList.contains('hidden')) {
                        customInput.classList.add('hidden');
                        customInput.removeAttribute('required');
                        if (wrapper) wrapper.style.display = 'block';
                        select.setAttribute('required', 'true');
                    }

                    // Set select value
                    select.value = standardOpt.value;
                    select.dispatchEvent(new Event('change', { bubbles: true }));

                    // Find matching custom-option in custom-select-wrapper and trigger click
                    let optionHandled = false;
                    if (wrapper) {
                        const customOptions = wrapper.querySelectorAll('.custom-option');
                        const targetVal = (standardOpt.value || standardOpt.textContent).trim().toLowerCase();
                        for (const cOpt of customOptions) {
                            // Match via data-value (set by applyCustomDropdown) — avoids icon text contamination
                            const cVal = (cOpt.dataset.value || '').trim().toLowerCase();
                            if (cVal === exTrimmed || cVal === targetVal) {
                                cOpt.click();
                                optionHandled = true;
                                break;
                            }
                        }
                        if (!optionHandled) {
                            const triggerText = wrapper.querySelector('.trigger-text');
                            if (triggerText) {
                                triggerText.textContent = standardOpt.text || standardOpt.value;
                            }
                        }
                    }

                    // Ensure autoFill runs
                    if (!optionHandled && typeof window.handleAutoFill === 'function') {
                        window.handleAutoFill(standardOpt.value);
                    }
                } else {
                    // Custom exercise: ensure custom input mode is active
                    if (toggleBtn && !toggleBtn.classList.contains('active')) {
                        toggleBtn.click();
                    } else if (customInput && customInput.classList.contains('hidden')) {
                        customInput.classList.remove('hidden');
                        customInput.setAttribute('required', 'true');
                        if (wrapper) wrapper.style.display = 'none';
                        select.removeAttribute('required');
                    }

                    if (customInput) {
                        customInput.value = ex;
                        customInput.dispatchEvent(new Event('input', { bubbles: true }));
                        customInput.dispatchEvent(new Event('change', { bubbles: true }));
                        customInput.dispatchEvent(new Event('blur', { bubbles: true }));
                        if (typeof window.handleAutoFill === 'function') {
                            window.handleAutoFill(ex);
                        }
                    }
                }

                // Highlight active item visually in checklist
                checklist.querySelectorAll('.checklist-item').forEach(item => item.classList.remove('selected'));
                tag.classList.add('selected');

                // Smooth scroll to Log Workout card
                const logCard = document.querySelector('.card-log-workout');
                if (logCard) {
                    logCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
                }

                // Focus reps input so user can instantly log
                const repsInput = document.getElementById('reps');
                if (repsInput) {
                    setTimeout(() => repsInput.focus(), 350);
                }

                tag.style.transform = 'scale(1.08)';
                setTimeout(() => {
                    tag.style.transform = 'scale(1)';
                }, 200);
            });

            checklist.appendChild(tag);
        });
    };

    // Save / Update Routine Button
    if (btnSave) btnSave.addEventListener('click', () => {
        const name = nameInput.value.trim();
        if (!name) return alert("Enter a name");

        const selected = [];
        selectionList.querySelectorAll('input:checked').forEach(cb => selected.push(cb.value));
        if (selected.length === 0) return alert("Select at least one exercise");

        if (editingRoutineId !== null) {
            // UPDATE existing
            localRoutines = localRoutines.map(r =>
                r.id === editingRoutineId ? { ...r, name, exercises: selected } : r
            );
            editingRoutineId = null;
        } else {
            // CREATE new
            localRoutines.push({ id: Date.now(), name, exercises: selected });
        }

        saveRoutineToServer();

        nameInput.value = '';
        createView.classList.add('hidden');
        listView.classList.remove('hidden');
        if (btnSave) btnSave.textContent = 'Save Routine';
    });

    const routinesApi = {
        startRoutine: (routine) => startRoutine(routine),
        closeModal: () => closeModal(),
        openModal: () => openModal(),
        addRoutine: (routine) => {
            localRoutines.unshift(routine);
            saveRoutineToServer();
        },
        saveRoutineToServer: () => saveRoutineToServer(),
        getLocalRoutines: () => localRoutines
    };

    const trainingGuideModule = initTrainingGuide({ app, db, auth, elements, routinesApi });

    renderList();

    return {
        loadRoutinesFromServer,
        trainingGuideModule,
        startRoutine,
        checkProgress: (exerciseName) => {
            if (!activeRoutine) return false;
            const target = activeRoutine.exercises.find(e => e.toLowerCase() === exerciseName.toLowerCase());
            if (target && !activeRoutine.progress.includes(target)) {
                activeRoutine.progress.push(target);
                renderChecklist();
                if (activeRoutine.progress.length === activeRoutine.exercises.length) {
                    activeRoutine = null;
                    widget.classList.add('hidden');
                    return true;
                }
            }
            return false;
        }
    };
};
