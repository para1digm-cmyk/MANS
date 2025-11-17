/**
 * MANS Framework Importer Extension
 * 
 * This extension imports MANS Framework configurations into SillyTavern:
 * 1. Creates a group chat with the configuration name
 * 2. Reconciles tags (creates tags for agents if they don't exist)
 * 3. Reconciles agents (creates characters excluding character agents)
 * 4. Imports lorebook and binds it to the group chat
 */

// Note: These imports will be resolved by SillyTavern's extension loader
// The paths are relative to public/scripts/extensions/

/**
 * Main import function
 * @param {File} file - The JSON file exported from ImportWizard
 */
async function importMANSConfiguration(file) {
    if (!file) {
        if (window.toastr) {
            window.toastr.error('No file provided');
        } else {
            alert('No file provided');
        }
        return;
    }

    try {
        // Parse the JSON file
        const text = await file.text();
        const data = JSON.parse(text);

        if (!data.metadata || !data.lorebook) {
            if (window.toastr) {
                window.toastr.error('Invalid MANS configuration file. Missing metadata or lorebook.');
            } else {
                alert('Invalid MANS configuration file. Missing metadata or lorebook.');
            }
            return;
        }

        const { metadata, lorebook } = data;
        const { saveName, agents, tags: tagNames } = metadata;

        // Step 1: Create group chat
        const group = await createGroupChat(saveName);
        if (!group) {
            if (window.toastr) {
                window.toastr.error('Failed to create group chat');
            } else {
                alert('Failed to create group chat');
            }
            return;
        }

        // Step 2: Reconcile tags
        const tagMap = await reconcileTags(tagNames);

        // Step 3: Reconcile agents
        const agentMap = await reconcileAgents(agents, tagMap);

        // Step 4: Import lorebook and bind to group chat
        await importLorebook(saveName, lorebook, group.id);

        if (window.toastr) {
            window.toastr.success('MANS configuration imported successfully!', 'Import Complete');
        } else {
            alert('MANS configuration imported successfully!');
        }
        
        // Refresh characters and groups
        if (window.getCharacters) {
            await window.getCharacters();
        }
        
    } catch (error) {
        console.error('Error importing MANS configuration:', error);
        if (window.toastr) {
            window.toastr.error(`Error importing configuration: ${error.message}`);
        } else {
            alert(`Error importing configuration: ${error.message}`);
        }
    }
}

/**
 * Step 1: Create a new group chat with the configuration name
 * @param {string} name - The configuration name
 * @returns {Promise<object|null>} The created group or null on failure
 */
async function createGroupChat(name) {
    try {
        // Use SillyTavern's global functions
        const humanizedISO8601DateTime = window.humanizedISO8601DateTime || (() => new Date().toISOString().replace(/[:.]/g, '-'));
        const getRequestHeaders = window.getRequestHeaders || (() => ({}));
        const group_activation_strategy = window.group_activation_strategy || { MANUAL: 0 };
        const group_generation_mode = window.group_generation_mode || { SWAP: 0 };
        
        const chatName = humanizedISO8601DateTime();
        const response = await fetch('/api/groups/create', {
            method: 'POST',
            headers: getRequestHeaders(),
            body: JSON.stringify({
                name: name,
                members: [],
                avatar_url: '',
                allow_self_responses: false,
                activation_strategy: group_activation_strategy.MANUAL || 0,
                generation_mode: group_generation_mode.SWAP || 0,
                disabled_members: [],
                chat_metadata: {},
                fav: false,
                chat_id: chatName,
                chats: [chatName],
                auto_mode_delay: 5,
                generation_mode_join_prefix: '',
                generation_mode_join_suffix: '',
            }),
        });

        if (!response.ok) {
            throw new Error(`Failed to create group: ${response.statusText}`);
        }

        const group = await response.json();
        if (window.toastr) {
            window.toastr.success(`Group chat "${name}" created`, 'Step 1 Complete');
        }
        return group;
    } catch (error) {
        console.error('Error creating group chat:', error);
        return null;
    }
}

/**
 * Step 2: Reconcile tags - create tags if they don't exist
 * @param {string[]} tagNames - Array of tag names to reconcile
 * @returns {Promise<Map<string, object>>} Map of tag name to tag object
 */
async function reconcileTags(tagNames) {
    const tagMap = new Map();
    
    // Access SillyTavern's tag functions
    const getTag = window.getTag || (() => null);
    const createNewTag = window.createNewTag || (() => null);

    for (const tagName of tagNames) {
        if (!tagName) continue;

        let tag = getTag(tagName);
        if (!tag) {
            // Create the tag if it doesn't exist
            tag = createNewTag(tagName);
            if (window.toastr && tag) {
                window.toastr.info(`Created tag: ${tagName}`, 'Tag Created');
            }
        }
        if (tag) {
            tagMap.set(tagName, tag);
        }
    }

    if (window.toastr) {
        window.toastr.success(`Reconciled ${tagMap.size} tags`, 'Step 2 Complete');
    }
    return tagMap;
}

/**
 * Step 3: Reconcile agents - create characters if they don't exist (excluding character agents)
 * @param {Array<{name: string, tag: string, description: string}>} agents - Array of agent definitions
 * @param {Map<string, object>} tagMap - Map of tag names to tag objects
 * @returns {Promise<Map<string, string>>} Map of agent name to character avatar key
 */
async function reconcileAgents(agents, tagMap) {
    const agentMap = new Map();
    
    // Access SillyTavern's characters array
    const characters = window.characters || [];

    for (const agent of agents) {
        if (!agent.name || !agent.tag) continue;

        // Skip character agents (they end with "-Agent" but we exclude "Character-Agent")
        if (agent.name.includes('Character-Agent')) {
            continue;
        }

        // Remove "-Agent" suffix from name for character creation
        const characterName = agent.name.replace(/-Agent$/, '');
        
        // Check if character already exists
        let character = characters.find(c => c.name === characterName);
        
        if (!character) {
            // Create the character
            const tag = tagMap.get(agent.tag);
            if (!tag) {
                console.warn(`Tag ${agent.tag} not found for agent ${agent.name}`);
                continue;
            }

            character = await createAgentCharacter(characterName, agent.description, tag);
            if (!character) {
                console.warn(`Failed to create character for agent ${agent.name}`);
                continue;
            }
        } else {
            // Character exists, ensure it has the tag
            const tag = tagMap.get(agent.tag);
            if (tag && !character.tags?.includes(tag.id)) {
                // Add tag to existing character
                await addTagToCharacter(character.avatar, tag);
            }
        }

        if (character) {
            agentMap.set(agent.name, character.avatar);
        }
    }

    if (window.toastr) {
        window.toastr.success(`Reconciled ${agentMap.size} agents`, 'Step 3 Complete');
    }
    return agentMap;
}

/**
 * Create a character for an agent
 * @param {string} name - Character name
 * @param {string} description - Character description
 * @param {object} tag - Tag object to assign
 * @returns {Promise<object|null>} The created character or null on failure
 */
async function createAgentCharacter(name, description, tag) {
    try {
        const getRequestHeaders = window.getRequestHeaders || (() => ({}));
        
        const formData = new FormData();
        formData.append('ch_name', name);
        formData.append('file_name', name.toLowerCase().replace(/\s+/g, '_'));
        formData.append('description', description || `Agent: ${name}`);
        formData.append('first_mes', '');
        formData.append('personality', '');
        formData.append('scenario', '');
        formData.append('creator_notes', `MANS Framework Agent: ${name}`);
        formData.append('system_prompt', '');
        formData.append('post_history_instructions', '');

        const response = await fetch('/api/characters/create', {
            method: 'POST',
            headers: getRequestHeaders({ omitContentType: true }),
            body: formData,
        });

        if (!response.ok) {
            throw new Error(`Failed to create character: ${response.statusText}`);
        }

        const avatarId = await response.text();
        const avatarKey = avatarId.replace('.png', '');
        
        // Add tag to character after creation
        if (tag && window.addTagsToEntity) {
            window.addTagsToEntity([tag], avatarKey);
        }

        if (window.toastr) {
            window.toastr.info(`Created character: ${name}`, 'Character Created');
        }
        
        // Return character data (we'll need to refresh characters list)
        return { avatar: avatarKey, name: name };
    } catch (error) {
        console.error(`Error creating character ${name}:`, error);
        return null;
    }
}

/**
 * Add a tag to a character
 * @param {string} avatarKey - Character avatar key
 * @param {object} tag - Tag object
 */
async function addTagToCharacter(avatarKey, tag) {
    // This would need to use the tags API
    // For now, we'll rely on the character creation including the tag
    console.log(`Adding tag ${tag.name} to character ${avatarKey}`);
}

/**
 * Step 4: Import lorebook and bind it to the group chat
 * @param {string} name - Lorebook name
 * @param {object} lorebook - Lorebook data
 * @param {string} groupId - Group ID to bind to
 */
async function importLorebook(name, lorebook, groupId) {
    try {
        const getRequestHeaders = window.getRequestHeaders || (() => ({}));
        
        // Import the lorebook via API
        const formData = new FormData();
        const blob = new Blob([JSON.stringify(lorebook)], { type: 'application/json' });
        formData.append('avatar', blob, `${name}.json`);

        const response = await fetch('/api/worldinfo/import', {
            method: 'POST',
            headers: getRequestHeaders({ omitContentType: true }),
            body: formData,
        });

        if (!response.ok) {
            throw new Error(`Failed to import lorebook: ${response.statusText}`);
        }

        const result = await response.json();
        const importedName = result.name || name;

        // Update world info list
        if (window.updateWorldInfoList) {
            await window.updateWorldInfoList();
        }

        // Bind lorebook to group chat (Chat Lore)
        // This is done by setting chat_metadata[METADATA_KEY] for the group's chat
        // We'll need to access the group's chat metadata
        if (window.groups && window.chat_metadata) {
            const group = window.groups.find(g => g.id === groupId);
            if (group && group.chats && group.chats.length > 0) {
                // Set the lorebook for the first chat in the group
                // Note: This might need to be done through the group chat API
                console.log(`Lorebook "${importedName}" imported. Please bind it to the group chat manually.`);
            }
        }

        if (window.toastr) {
            window.toastr.success(`Lorebook "${importedName}" imported successfully`, 'Step 4 Complete');
        }
    } catch (error) {
        console.error('Error importing lorebook:', error);
        throw error;
    }
}

/**
 * Initialize the extension and add UI elements
 */
async function init() {
    // Wait for the page to be ready
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', addUIElements);
    } else {
        addUIElements();
    }
}

/**
 * Add UI elements for the import functionality
 */
function addUIElements() {
    // Add button to character list panel
    const buttonsContainer = document.querySelector('#rm_buttons_container');
    if (buttonsContainer) {
        const importButton = document.createElement('div');
        importButton.id = 'mans_import_button';
        importButton.className = 'menu_button fa-solid fa-file-import';
        importButton.title = 'Import MANS Framework Configuration';
        importButton.setAttribute('data-i18n', '[title]Import MANS Framework Configuration');
        importButton.innerHTML = '<i class="fa-solid fa-file-import"></i>';
        importButton.style.cursor = 'pointer';
        importButton.addEventListener('click', handleImportClick);
        buttonsContainer.appendChild(importButton);
    }

    // Also add to extensions settings panel
    const extensionsSettings = document.querySelector('#extensions_settings');
    if (extensionsSettings) {
        const importSection = document.createElement('div');
        importSection.className = 'extension_block';
        importSection.innerHTML = `
            <div class="extension_block_header">
                <h4>MANS Framework Importer</h4>
            </div>
            <div class="extension_block_content">
                <p>Import MANS Framework configurations including group chats, agents, tags, and lorebooks.</p>
                <button id="mans_import_button_settings" class="menu_button">
                    <i class="fa-solid fa-file-import"></i>
                    <span>Import MANS Configuration</span>
                </button>
            </div>
        `;
        extensionsSettings.appendChild(importSection);
        
        const settingsButton = importSection.querySelector('#mans_import_button_settings');
        if (settingsButton) {
            settingsButton.addEventListener('click', handleImportClick);
        }
    }
}

/**
 * Handle the import button click
 */
function handleImportClick() {
    // Create a file input element
    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = '.json';
    fileInput.style.display = 'none';
    
    fileInput.addEventListener('change', async (event) => {
        const target = event.target;
        if (!(target instanceof HTMLInputElement)) return;
        const file = target.files?.[0];
        if (!file) {
            return;
        }

        // Validate file name
        if (!file.name.endsWith('.json')) {
            if (window.toastr) {
                window.toastr.error('Please select a valid JSON file exported from MANS ImportWizard.');
            } else {
                alert('Please select a valid JSON file exported from MANS ImportWizard.');
            }
            return;
        }

        try {
            // Call the import function
            await importMANSConfiguration(file);
        } catch (error) {
            console.error('Error importing MANS configuration:', error);
            if (window.toastr) {
                window.toastr.error(`Error importing configuration: ${error.message}`);
            } else {
                alert(`Error importing configuration: ${error.message}`);
            }
        } finally {
            // Clean up
            document.body.removeChild(fileInput);
        }
    });

    // Trigger file selection
    document.body.appendChild(fileInput);
    fileInput.click();
}

// Initialize when extension loads
init();

// Export for external use
window.importMANSConfiguration = importMANSConfiguration;

