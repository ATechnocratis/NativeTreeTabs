
# Native Tree Tabs for Firefox

   A script that extends the native vertical tabs. Adding the ability to adopt tree-like structure automatically and more.


<img  height="375" alt="Preview" src="https://github.com/user-attachments/assets/7a2fd28d-7416-4320-be73-062a59670a73" />

<img height="375" alt="Styling" src="https://github.com/user-attachments/assets/a25dab58-1698-49b8-9744-f6b0953f83a5" />



## Features
(click to expand)
<details>
<summary> <b> Fast & Lightweight </b> </summary>

 - Only extends the native tabs.
 - No recreation or extra resources.
 - Tab Groups support
 - Split views support
 - Keeps and extends the native tab context menu
 - Session Restore friendly
</details >

<details>
<summary> <b> Tab Panels (Workspaces)</b></summary>

 - Organize tabs in Workspaces for even less clutter
 - Left click the Panel Header to open the Panel List
 - Create or select another panel
 - Drag the listed panels to reorder them
 - Middle click the header to instantly open a new panel
 - Scroll on the header to switch between the panels
 - Right click the header or a Panel in the dropdown list to open the Panel Context Menu
 - Rename the panel, set an icon, manage its tabs, expand/collapse its trees (`ctrl + click` to expand/collapse Tab Groups too) 
 - Move tabs between panels from the tab context menu (right click a tab)
 - Move a Tab Group in the Manage Group Popup(right click a Group label) or by multi-selecting all of its tabs
</details>

<details>
<summary> <b> Tree features </b></summary>
 
 - Collapse/Expand a subtree by clicking the parent favicon.
 - Right click a favicon to select a whole subtree.
 - Middle click the close button to close a tab and the tree under it
 - Clicking the close button\middle click on a collapsed tree parent tab, will close the whole tree
 - Option to automatically collapse trees/groups in settings
 - Hover a collapsed tree root to see a popup of the collapsed tabs
 - Drag and drop support.
</details>

<details>
<summary> <b> Organize with Nest tabs.</b></summary>

 - Right click a tab(s) and select `Nest tabs`
 - A new tree root will be created and all the selected tabs/trees will be under it
 - Nest tabs will collapsed the tree on click just like Tab Groups
 - Right click to rename them, change color or icon
</details>

<details>
<summary> <b> Sidebar Expand on hover support</b></summary>
   
  - Just enable the expand sidebar on hover option in sidebar settings.
  - Or enable the window size mode aware, Smart sidebar resizer in the script settings.
</details>

<details>
<summary> <b> Keyboard shortcuts.</b></summary>

 - `Ctrl + Comma(,)` to switch to the next panel or `Ctrl + Shift + Comma(,)` for reverse order
 - `Ctrl + Alt + Comma(,)` to create a new panel
 - `Ctrl + Alt + Left/Right arrow` to change the tab indention level
 - `Ctrl + Alt + Up/Down arrow` to move the tab and change indention level
 - `Ctrl + Shift + F` to switch to previous active tab
 - `Ctrl + Shift + A` to make the active tab to Always Display

- Modify/remove keyboard shortcuts on the settings
</details>

<details>
<summary> <b>Settings</b></summary>

 - Open the <strong>Customize Sidebar</strong> settings* and find the Tree Tabs section
 - Change script/browser behavior
 - Change style and margins
 - Modify/remove keyboard shortcuts
 - *click the gear icon at the bottom of the sidebar or right click the sidebar and select `Customize Sidebar` from the Menu. 
</details>

<details>
<summary> <b>Extra features</b></summary>

 - Per domain tab coloring (with custom rules and automatic option)
 - Drag a tab without switching to it
 - Right click drag to select multiple tabs
 - Option to open new tabs at the top of the sidebar
 - Bookmarks toolbar position adjust, to have a steady sidebar top position
 - Smart Sidebar expand/collapse based on window size mode (Maximized/Normal)
 - Tab flip: switch to previous active tab when the current active tab is clicked in the tab strip
 - Option to close tabs with the back button(mouse), when no previous history state exists to go back to
 - Tab media playback control button next to the sound icon
 - Set a tab to always display next to the active tab
 - Manually color tabs from the context menu
 - Configurable in the settings
</details>

## Installation
- Install a userchrome.js loader.
  - An updated one is [fx-autoconfig by MrOtherGuy](https://github.com/MrOtherGuy/fx-autoconfig)
- Download the latest [NativeTreeTabs.uc.js](https://github.com/ATechnocratis/NativeTreeTabs/releases/latest/download/NativeTreeTabs.uc.js) file
- Place it in your Firefox profile:
   - `/chrome/JS/` folder (if using fx-autoconfig)
   - or `/chrome/` folder (for other loaders)
- Restart Firefox.
- Done!

You can customize the script style and behavior in the <strong>Customize Sidebar</strong> settings.

<b>Important</b>: To avoid conflicts, make sure no extensions that move/sort/organize tabs are enabled.

## Updating

- The script will automatically update to the latest version, when it is available and supported.
- Option to disable automatic updates and manually check for new versions and install them in the settings.

## Compatibility
- Expected to work on stable Firefox release, tested on Nightly and ESR 153.
- Non-guaranteed support (might be conflicts) for Firefox forks

## Uninstalling
Simple delete the script file.

You might want to enable the <strong>Drag tabs to create Tab Groups</strong>, and the <strong>Smart Group suggestions</strong> options in the browser settings that the script force disables.

