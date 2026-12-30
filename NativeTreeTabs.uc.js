// ==UserScript==
// @name           Native Tree Tabs
// @version        0.4.9.3
// @supports       153+
// @branch         main
// ==/UserScript==

/*
-----Contents------
  - Main Object
  - Helper Functions
  - Extra features
  - Auto-update
  - Settings
  - Run script
  - Main CSS
-------------------
*/

(function() {
/************************************************************/
/*************       Main Object segment        *************/
/************************************************************/

  const isTab = element => !!(element != null && element.tagName == "tab");
  const moveChildren = true;
  const MAX_STACK_SIZE = 30;
  const CUSTOMIZE_URL = "chrome://browser/content/sidebar/sidebar-customize.html";
  const SCRIPT_FILENAME = "NativeTreeTabs.uc.js";
  const REPO = "ATechnocratis/NativeTreeTabs";
  let _colorizedDomains = [];

  window.nativeTreeTabs = {
    _tabEvents: ["SSTabRestoring", "TabClose", "TabOpen", "TabMove", "TabSelect", "TabUnpinned", "TabGroupUngroup", "TabGroupCreateByUser", "TabGrouped", "TabUngrouped"],
    _initialized: false,
    _debuggingMsg: false,
    _updatingPref: null,
    lastId: 0,
    tabsIds: new Map(),
    originalAddTab: null,
    originalRemoveTab: null,
    originalRemoveTabs: null,
    originalPinTab: null,
    originalUnpinTab: null,
    originalReplaceTabWithWindow: null,
    originalAdoptTabGroup: null,
    originalReplaceGroupWithWindow: null,
    originalAddTabSplitView: null,
    originalUpdateContextMenu: null,
    originalAddToMultiSelectedTabs: null,
    originalSelectAllTabs: null,
    originalAdvanceSelectedTab: null,
    original_findTabToBlurTo: null,
    originalCloseTabOrWindow: null,
    original_getTabsToTheEndFrom: null,
    original_getTabsToTheStartFrom: null,
    originalRemoveAllTabsBut: null,
    originalPreviewPanelActivate: null,
    originalPreviewPanelDeactivate: null,
    originalGoBack: null,
    originalTabBoxEnsureElementIsVisible: null,
    shortcuts: [],
    customStyle: [],
    domElements: [],
    observedPrefs: new Map(),
    observersList: [],
    selectedPanel: null,
    previousSelectedPanel: null,
    tabPanels: [],
    hoverTabs: [],
    allowHoverTabsClear: true,
    previousSelectedTab: [],
    selectedTab: null,
    contextTab: null,
    contextTabs: null,
    setIconAndColorPopup: {
      setRandomIcon: null,
      initPanelWithIcon: null,
      openIconAndColorSelector: null
    },
    autoUpdate: {
      value: true,
      onEnable: startAutoUpdateChecker,
      onDisable: stopAutoUpdateChecker,
    },
    defaultPanelName: {
      value: "Default Panel"
    },
    switchOnClose: {
      value: "0,2,1,3,4,5,8,9,6,7"
    },
    openNewTabsLocation: {
      value: 0,
    },
    goBackBehavior: {
      value: 0,
      timer: 1,
    },
    globalTabsClose: {
      value: 0,
    },
    moveNewTabsDirectlyUnderParent: {
      value: true
    },
    lockCtrlTabInPanel: {
      value: true
    },
    noSwitchOnTabDrag: {
      value: true
    },
    switchSelectedOnClick: {
      value: false
    },
    switchSelectedOnClickStayOnPanel: {
      value: true
    },
    hopOverUnloadedTabs: {
      value: false
    },
    hopOverCollapsedTabsIncludeRestoredTabs: {
      value: true
    },
    hopOverCollapsedTabs: {
      value: true
    },
    collapseTreesAutomatically: {
      value: false
    },
    collapseGroupsAutomatically: {
      value: false
    },
    changePanelOnScroll: {
      value: true,
      onEnable: switchPanelOnScrollToggle,
      onDisable: switchPanelOnScrollToggle,
    },
    autohideSidebar: {
      value: false,
      onEnable: smartSidebarResize,
      onDisable: smartSidebarResize,
    },
    autohideSidebarNormalModeAutoExpand: {
      value: false,
      onEnable: toggleSidebars,
      onDisable: toggleSidebars,
    },
    addColorTabContext: {
      value: false
    },
    autoColorTabs: {
      value: false,
      onEnable: colorizeTabsByDomain,
      onDisable: colorizeTabsByDomain,
    },
    colorGenParameters: {
      value: null,
    },
    colorGenSeed: {
      value: 535
    },
    generatedColors: [],
    generatedColorsLight: [],

    init: function() {

      // Disable the enable/disable toggle button
      setPref("treeTabs.loading", true);

      //Finds the script version to display
      let version = "";
      let scriptName = "Native Tree Tabs"
      try {
        if (typeof _uc !== 'undefined') {
          //Xiaoxiaoflood loader
          version = Object.values(_uc.scripts).find(x => x.name == scriptName).version;
        } else if (typeof UC_API !== 'undefined') {
          // MrOtherGuy/fx-autoconfig
          version = UC_API.Scripts.getScriptData().find(x => x.name == scriptName).version;
        } else if (typeof userChrome_js !== 'undefined') {
          //alice0775/userChrome.js not tested yet
          version = userChrome_js.Scripts.getScriptData().find(x => x.name == scriptName).version;
        }
        if (version != null) {
          setPref("treeTabs.version", version);
        }
      } catch (error) {
        console.error(error);
      }

      this._debuggingMsg = (getPref("treeTabs.debuggingEnabled")) ? true : false;

      //Check if disabled
      let enabled = getPref("treeTabs.enabled");
      if (enabled == false) {
        //only load settings in sidebar customize => to re enable
        Services.prefs.addObserver("treeTabs.enabled", this);
        Services.obs.addObserver(modifyCustomizePage.observeDocs, "chrome-document-global-created", false);
        return;
      } else {
        setPref("treeTabs.enabled", true);
      }
      Services.prefs.addObserver("treeTabs.enabled", this);

      this.initPreferences();

      //initialize Tab Panels 
      let [tabpanelsElements, NTTstyle] = addNTTSidebarHeader();
      this.domElements.push(...tabpanelsElements);
      this.customStyle.push(NTTstyle);

      let globalPinnedElements = addglobalPinnedTabs();
      this.domElements.push(...globalPinnedElements);

      let nestTabElements = addNestTabsInTabContextMenu();
      this.domElements.push(...nestTabElements);

      // Generate colors to be used for tab coloring
      if (this.autoColorTabs) {
        this.generateColorsForAutoColorize();
      }

      //Check if tabs existed before initialization
      gBrowser.tabs.forEach((tab) => {
        this.initTab(tab);
        this.attachTabListeners(tab);
      }, this);

      //Add listeners
      //Tab events
      this._tabEvents.forEach(function(aEvent) {
        gBrowser.tabContainer.addEventListener(aEvent, this);
      }, this);
      //Used for onlocation change to set tab domain attribute
      gBrowser.addTabsProgressListener(this);

      //-----Wrap some default functions-----
      // Useful when no event is omitted
      // or something needs to be executed
      // before the default function executes
      this.defaultFunctionWrap();

      //Used to find if the clicked tab is actually the selected tab or the too be selected 
      gBrowser.tabContainer.addEventListener("mousedown", this, true);

      this.addTabGroupCreateListeners();
      let mainStyleLoaded = false;

      if (getPref("treeTabs.style.bookmarksToolbarReposition") === true) {
        let toolbarShow = getPref("browser.toolbars.bookmarks.visibility");
        if (toolbarShow != "never") {
          mainStyleLoaded = true;
          loadNTTstyleInitial(toolbarShow);
        }
      }

      if (!mainStyleLoaded) {
        this.customStyle.push(loadNTTstyle());
      }

      // domain based tab colors custom rules
      updateDomainColorRulesStyle();

      //add keyboard shortcuts
      this.addKeyboardShortcuts();
      window.addEventListener("keydown", this, true);

      //update selected tabs
      this.selectedTab = gBrowser.selectedTab;
      if (this.selectedPanel != null) {
        this.selectedPanel.selectedTab = gBrowser.selectedTab;
      }

      //observe sidebar settings document open
      modifyCustomizePage.start();

      //add Always Display Tab functionality
      let [alwaysOnElements] = initAlwaysDisplayTab();
      this.domElements.push(...alwaysOnElements);

      //add media play/pause button on every tab
      mediaControl.attachTabMediaListeners();

      //Move bookmarks toolbar on the side of the sidebar
      personalToolbarAdjuster();

      //-------------------
      console.log("Native Tree Tabs loaded.");
      this._initialized = true;
      clearUserPref("treeTabs.loading");
    },

    uninit: function() {
      // used to disable enable/disable button
      setPref("treeTabs.loading", true);

      //Remove listeners and observers
      gBrowser.removeTabsProgressListener(this);
      this._tabEvents.forEach(function(aEvent) {
        gBrowser.tabContainer.removeEventListener(aEvent, this);
      }, this);
      for (const topic of this.observedPrefs.keys()) {
        Services.prefs.removeObserver(topic, this);
      };

      window.removeEventListener("keydown", this, true);
      gBrowser.tabContainer.removeEventListener("mousedown", this, true);

      Object.values(this).filter(key => key != null && key.hasOwnProperty("onEnable")).forEach(function(property) {
        if (property.value === true) {
          property.onDisable.call(this, false);
        }
      });

      //Restore default functions
      gBrowser.addTab = this.originalAddTab;
      gBrowser.removeTab = this.originalRemoveTab;
      gBrowser.removeTabs = this.originalRemoveTabs;
      gBrowser.pinTab = this.originalPinTab;
      gBrowser.unpinTab = this.originalUnpinTab;
      gBrowser.replaceTabWithWindow = this.originalReplaceTabWithWindow;
      gBrowser.adoptTabGroup = this.originalAdoptTabGroup;
      gBrowser.replaceGroupWithWindow = this.originalReplaceGroupWithWindow;
      gBrowser.addTabSplitView = this.originalAddTabSplitView;
      TabContextMenu.updateContextMenu = this.originalUpdateContextMenu;
      gBrowser.addToMultiSelectedTabs = this.originalAddToMultiSelectedTabs;
      gBrowser.selectAllTabs = this.originalSelectAllTabs;
      gBrowser.tabContainer.advanceSelectedTab = this.originalAdvanceSelectedTab;
      gBrowser._findTabToBlurTo = this.original_findTabToBlurTo;
      BrowserCommands.closeTabOrWindow = this.originalCloseTabOrWindow;
      gBrowser._getTabsToTheEndFrom = this.original_getTabsToTheEndFrom;
      gBrowser._getTabsToTheStartFrom = this.original_getTabsToTheStartFrom;
      gBrowser.RemoveAllTabsBut = this.originalRemoveAllTabsBut;
      gBrowser.tabContainer.previewPanel.activate = this.originalPreviewPanelActivate;
      gBrowser.tabContainer.previewPanel.deactivate = this.originalPreviewPanelDeactivate;
      gBrowser.goBack = this.originalGoBack;

      const box = document.getElementById("tabbrowser-arrowscrollbox");
      if (box) {
        box.ensureElementIsVisible = this.originalTabBoxEnsureElementIsVisible;
      }

      nativeTreeTabs.hoverTabs.forEach((aTab) => {
        aTab.removeAttribute("multiselected");
      });
      nativeTreeTabs.hoverTabs = [];

      //Remove styles
      let styleSvc = Cc["@mozilla.org/content/style-sheet-service;1"].getService(
        Ci.nsIStyleSheetService
      );
      this.customStyle.forEach(function(style) {
        styleSvc.unregisterSheet(style[0], style[1]);
      });
      let unRegisterOnly = true;
      updateDomainColorRulesStyle(unRegisterOnly);

      if (this.domainAutoColorStyles != null) {
        this.domainAutoColorStyles.forEach(function(style) {
          styleSvc.unregisterSheet(style[0], style[1]);
        });
      }

      this.domainAutoColorStyles = [];
      this.customStyle = [];

      _colorizedDomains.length = 0;
      this.generatedColors = [];
      this.generatedColorsLight = [];

      //Remove custom elements
      this.domElements.forEach(function(element) {
        if (element) {
          element.remove();
        }
      });
      this.domElements = [];

      this.observersList.forEach(
        (observer) => {
          observer.disconnect();
        }
      );
      this.observersList = [];
      document.querySelectorAll(".group-tab-counter").forEach(
        (element) => {
          element.remove();
        }
      );

      this.tabPanels = [];
      this.selectedPanel = null;

      clearAlwaysOn();

      stopAutoUpdateChecker();

      mediaControl.unregisterTabMediaListeners();

      async function freeTabs() {
        // For each tab
        // remove all the attributes the script sets
        // and each custom element appended
        // Keeps the customtabdata
        async function freeTab(aTab) {
          nativeTreeTabs.removeTabListeners(aTab);
          aTab.removeAttribute("tree-id");
          aTab.removeAttribute("tree-depth");
          aTab.removeAttribute("panel-id");
          aTab.removeAttribute("tabPanel-hidden");
          unsetAsTwistedRoot(aTab, false);
          aTab.removeAttribute("hidden-child");
          aTab.removeAttribute("hidden-child-rootID");
          aTab.removeAttribute("domain");
          aTab.removeAttribute("global-pinned");
          delete aTab.globalPinned;
          aTab._currentDomain = null;
          if (aTab.hasAttribute("nestTab")) {
            let nestLabel = aTab.querySelector("[nestLabel]");
            if (nestLabel)
              nestLabel.remove();
            aTab.removeAttribute("nestTab");
          }
          aTab._nttInitialized = null;
        }

        for (let tab of gBrowser.tabs) {
          await freeTab(tab);
        }
        window.nativeTreeTabs.tabsIds.clear();
        //true finish
        window.nativeTreeTabs._initialized = false;
        clearUserPref("treeTabs.loading");
      }
      freeTabs();
      //will finish when freeTabs ends
    },

    onLocationChange(browser, webProgress, request, locationURI, flags) {
      let aTab = gBrowser.getTabForBrowser(browser);
      let oldDomain = aTab._currentDomain;
      let newDomain = setDomainAttr(aTab);
      if (this.autoColorTabs.value && newDomain != null && oldDomain != newDomain) {
        this.autoColorizeTabByDomain(aTab, newDomain);
        if (aTab.pinned) {
          setCustomTabValue(aTab, "lastDomain", newDomain);
        }
      }
    },

    handleEvent: function(aEvent) {
      switch (aEvent.type) {
        case "keydown": {
          this.keyboardListener(aEvent);
          break;
        }
        case "mousedown": {
          if (aEvent.button == 0) {
            let tabgroup = getClosest(aEvent.target, ".tab-group-label-container");
            if (tabgroup) {
              this.tabGroupDrag(getClosest(tabgroup, "tab-group"));
            } else {
              this.markTrueSelectedTab(aEvent);
            }
          } else if (aEvent.button == 2) {
            this.hoverSelectTabs(aEvent);
          }
          break;
        }
        case "click": {
          if (aEvent.button == 0 && aEvent.currentTarget.className === "tab-icon-stack") {
            this.twistyClick(aEvent);
          } else if (aEvent.button == 2 && aEvent.currentTarget.className === "tab-icon-stack") {
            this.selectTreeOnFaviconContext(aEvent);
          } else {
            this.closeTree(aEvent);
          }
          break;
        }
        case "dragstart": {
          if (getClosest(aEvent.target, ".tab-close-button") == null) {
            this.tabDragStart(aEvent);
          }
          break;
        }
        case "dragend": {
          if (getClosest(aEvent.target, ".tab-close-button") == null) {
            this.tabDragEnd(aEvent);
          }
          break;
        }
        case "TabOpen": {
          this.tabOpen(aEvent.target);
          break;
        }
        case "TabSelect": {
          this.tabSelected(aEvent.target);
          break;
        }
        case "SSTabRestoring": {
          this.tabRestore(aEvent.target);
          break;
        }
        case "TabClose": {
          this.tabClose(aEvent.target);
          break;
        }
        case "TabMove": {
          this.tabMove(aEvent.target, aEvent);
          break;
        }
        case "TabUnpinned": {
          this.tabUnpinned(aEvent.target);
          break;
        }
        case "TabGroupUngroup": {
          this.tabGroupUngroup(aEvent);
          break;
        }
        case "TabGroupCreateByUser":
        case "TabUngrouped":
        case "TabGrouped": {
          this.groupCountUpdate(aEvent.target);
          break;
        }
      }
    },

    addKeyboardShortcuts: function() {
      // Add keyboard shortcut for selected tab(s) moving/indention change
      // Tab Panel creation, Tab Panel cycle

      nativeTreeTabs.shortcutsMap = new Map();
      let shortcutId = 0;

      let createPanel = {
        action: nativeTreeTabs.tabPanelOpen,
        arguments: null,
        value: null,
        keys: null,
        id: shortcutId++
      };
      this.observeTopic("treeTabs.shortcuts.createPanel", createPanel, "Ctrl + Alt + ,");

      let switchPanel = {
        action: nativeTreeTabs.cycleTabPanels,
        arguments: 1,
        value: null,
        keys: null,
        id: shortcutId++
      };
      this.observeTopic("treeTabs.shortcuts.cycleTabPanels", switchPanel, "Ctrl + ,");

      let switchPanelReverse = {
        action: nativeTreeTabs.cycleTabPanels,
        arguments: -1,
        value: null,
        keys: null,
        id: shortcutId++
      };
      this.observeTopic("treeTabs.shortcuts.cycleTabPanelsReverse", switchPanelReverse, "Ctrl + Shift + ,");

      let indentTab = {
        action: nativeTreeTabs.indentTab,
        arguments: "in",
        value: null,
        keys: null,
        id: shortcutId++
      };
      this.observeTopic("treeTabs.shortcuts.indentTab", indentTab, "Ctrl + Alt + ArrowRight");

      let indentTabOut = {
        action: nativeTreeTabs.indentTab,
        arguments: "out",
        value: null,
        keys: null,
        id: shortcutId++
      };
      this.observeTopic("treeTabs.shortcuts.indentTabOut", indentTabOut, "Ctrl + Alt +ArrowLeft");

      let moveTabUp = {
        action: nativeTreeTabs.moveTab,
        arguments: "up",
        value: null,
        keys: null,
        id: shortcutId++
      };
      this.observeTopic("treeTabs.shortcuts.moveTabUp", moveTabUp, "Ctrl + Alt + ArrowUp");

      let moveTabDown = {
        action: nativeTreeTabs.moveTab,
        arguments: "down",
        value: null,
        keys: null,
        id: shortcutId++
      };
      this.observeTopic("treeTabs.shortcuts.moveTabDown", moveTabDown, "Ctrl + Alt + ArrowDown");

      let flipActive = {
        action: nativeTreeTabs.flipActive,
        arguments: null,
        value: null,
        keys: null,
        id: shortcutId++
      };
      this.observeTopic("treeTabs.shortcuts.flipActive", flipActive, "Ctrl + Shift + F");

      let togglAlwaysOnTab = {
        action: panelAlwaysOnTabToggle,
        arguments: null,
        value: null,
        keys: null,
        id: shortcutId++
      };
      this.observeTopic("treeTabs.shortcuts.toggleAlwaysOnTab", togglAlwaysOnTab, "Ctrl + Shift + A");
    },

    keyboardListener: function(aEvent) {
      const modsAndKey = (aEvent.ctrlKey ? 1 : 0) |
        (aEvent.altKey ? 2 : 0) |
        (aEvent.shiftKey ? 4 : 0) |
        (aEvent.metaKey ? 8 : 0) |
        (aEvent.keyCode << 4);

      let found = nativeTreeTabs.shortcutsMap.get(modsAndKey);
      if (found != null) {
        aEvent.preventDefault();
        aEvent.stopImmediatePropagation();
        let shortcut = nativeTreeTabs.shortcuts[found];
        shortcut.action.call(this, shortcut.arguments);
      }
    },

    moveSplitView: function(tabsToMove, insertionPoint) {
      tabsToMove.forEach(this.tabLeaveStrip, this);
      if (getTreeDepth(tabsToMove[0]) != 0 || getTreeDepth(tabsToMove[1]) != 0) {
        tabsToMove.forEach(function(cTab) {
          if (getTreeDepth(cTab) != 0) {
            setTreeDepth(cTab, 0);
          }
          if (!cTab.hasAttribute("skipMoveForced")) {
            skipNextMoveCheck(cTab);
          }
        }, this);
        nativeTreeTabs.moveTabsBefore(tabsToMove, getClosestZeroDepthTab(insertionPoint, "up"));
        tabsToMove.forEach(function(cTab) {
          removeSkipNextMoveCheck(cTab);
        }, this);
      }
    },

    //Fix children depth and maybe move them together with parent
    updateChildrenFromIndex: function(aTab, prevPosition, newPosition, tabOriginalDepth, groupState = false, forceMultiselected = false, splitViewCreation = false) {
      let tabsToMove = [];
      let depthUpdate = false;
      let depthFix = 1;
      let possibleChildIndex = (prevPosition >= newPosition) ?
        prevPosition + 1 : prevPosition;

      //Last tab moved or no next tab exists
      if (gBrowser.tabs.length <= possibleChildIndex)
        return;

      let nextTab = gBrowser.tabs[possibleChildIndex];

      if (nextTab === aTab) {
        nextTab = gBrowser.tabs[possibleChildIndex + 1];
      }
      if (aTab.splitViewId != null) {
        aTab = aTab.tabs[0];
      }
      if (aTab.splitview && !splitViewCreation && (prevPosition >= newPosition)) {
        nextTab = gBrowser.tabs[possibleChildIndex + 1];
      }
      let multiSelectedCheck = multiSelected(aTab) && !forceMultiselected;

      //Check if parent tab moved inside its own nested tree
      // if so skip moving the children and fix their depth
      let legalMove = (prevPosition < newPosition) ?
        checkInsideMove(aTab, nextTab, tabOriginalDepth) : true;

      let multiSelectIllegalMove = (!legalMove && multiSelectedCheck) ? true : false;

      // Move children if it was not an inside tree move and pref moveChildren is true
      legalMove = (legalMove && moveChildren) && (!multiSelectedCheck || aTab.hasAttribute("twisted-root"));

      //In case of twisted tree always move hidden children with root 
      if (aTab.hasAttribute("twisted-root") || legalMove) {
        depthUpdate = true;
        depthFix = parseInt(tabOriginalDepth, 10) - getTreeDepth(aTab);
      }
      let isIngroup = (aTab.group && groupState) ? true : false;
      let aTabTreeId = aTab.getAttribute("tree-id");
      let seenIds = new Map();

      while (nextTab) {
        //skip multiselected
        while (nextTab && multiSelected(nextTab) && !forceMultiselected && (!multiSelectIllegalMove && nextTab != aTab)) {
          let nextTabTreeDepth = getTreeDepth(nextTab);
          if (nextTabTreeDepth == null || nextTabTreeDepth <= tabOriginalDepth) {
            break;
          }
          nextTab = getNextTab(nextTab);
        }

        if (isIngroup) {
          //don't move collapsed tree children away in group creation
          while (isTab(nextTab) && nextTab.hasAttribute("hidden-child") && nextTab.getAttribute("hidden-child-rootID") != aTabTreeId) {
            let twistedRootId = nextTab.getAttribute("hidden-child-rootID");
            let nextTrueParent = seenIds.get(twistedRootId);
            if (nextTrueParent == null) {
              nextTrueParent = this.tabsIds.get(twistedRootId);
              if (nextTrueParent == null) {
                nextTrueParent = gBrowser.tabs.find(x => x.getAttribute("tree-id") === twistedRootId);
              }
              seenIds.set(twistedRootId, nextTrueParent);
            }
            let nextTabTreeDepth = getTreeDepth(nextTab);
            if (nextTabTreeDepth == null || nextTabTreeDepth <= tabOriginalDepth || !multiSelected(nextTrueParent)) {
              break;
            }
            nextTab = getNextTab(nextTab);
          }
        }

        if (!isTab(nextTab)) break;

        let nextTabTreeDepth = getTreeDepth(nextTab);
        if (nextTabTreeDepth == null || nextTabTreeDepth <= tabOriginalDepth ||
          (depthUpdate && !isHidden(nextTab) && !legalMove) ||
          (nextTab === aTab && legalMove)) {
          break;
        }
        if (depthUpdate) {
          if (nextTab.splitview) {
            if (!tabsToMove.includes(nextTab.splitview))
              tabsToMove.push(nextTab.splitview);
          } else {
            tabsToMove.push(nextTab);
          }
          skipNextMoveCheck(nextTab);
        }
        let newDepth = parseInt(nextTabTreeDepth, 10) - depthFix;
        setTreeDepth(nextTab, newDepth);
        nextTab = getNextTab(nextTab);
      }
      if (tabsToMove.length > 0) {
        if (aTab.splitview && splitViewCreation) {
          let position = getLastInTree(aTab);
          gBrowser.moveTabsAfter(tabsToMove, position, {
            metricsContext: gBrowser.TabMetrics.userTriggeredContext(
              gBrowser.TabMetrics.METRIC_SOURCE.DRAG_AND_DROP
            )
          });
        } else {
          gBrowser.moveTabsAfter(tabsToMove, aTab, {
            metricsContext: gBrowser.TabMetrics.userTriggeredContext(
              gBrowser.TabMetrics.METRIC_SOURCE.DRAG_AND_DROP
            )
          });
        }
        tabsToMove.forEach(function(cTab) {
          removeSkipNextMoveCheck(cTab);
        }, this);
      }
    },

    checkMoveUnderOwnTree: function(aTab, prevPosition, newPosition, tabOriginalDepth) {
      let depthUpdate = false;
      let depthFix = 1;
      let possibleChildIndex = (prevPosition >= newPosition) ?
        prevPosition + 1 : prevPosition;

      //Last tab moved or no next tab exists
      if (gBrowser.tabs.length <= possibleChildIndex)
        return false;

      let nextTab = gBrowser.tabs[possibleChildIndex];

      if (nextTab === aTab) {
        nextTab = gBrowser.tabs[possibleChildIndex + 1];
      }
      if (aTab.splitViewId != null) {
        aTab = aTab.tabs[0];
      }
      if (aTab.splitview && (prevPosition >= newPosition)) {
        nextTab = gBrowser.tabs[possibleChildIndex + 1];
      }
      let aTabTreeId = aTab.getAttribute("tree-id");
      while (nextTab) {
        if (!isTab(nextTab)) break;
        let nextTabTreeDepth = getTreeDepth(nextTab);
        if (nextTabTreeDepth == null || nextTabTreeDepth <= tabOriginalDepth ||
          nextTab === aTab) {
          break;
        }
        nextTab = getNextTab(nextTab);
      }
      if (nextTab === aTab) {
        return true;
      }
      return false;
    },

    //Similar to updateChildrenFromIndex
    // but updates children depth level ONLY
    //Used after dragend event, so must be
    // as light as possible
    // Useful when no tab move occurred but the
    // dragevent changed the parent depth level
    updateChildrenLite: function(aTab, tabOriginalDepth, andMultiselected = false) {
      let nextTab = getNextTab(aTab);
      let depthFix = parseInt(tabOriginalDepth, 10) - getTreeDepth(aTab);

      while (nextTab) {
        if (andMultiselected == false) {
          while (nextTab && multiSelected(nextTab)) {
            nextTab = getNextTab(nextTab);
          }
        }
        if (!isTab(nextTab))
          break;
        let nextTabTreeDepth = getTreeDepth(nextTab);
        if (nextTabTreeDepth == null || nextTabTreeDepth <= tabOriginalDepth) {
          break;
        }
        let newDepth = parseInt(nextTabTreeDepth, 10) - depthFix;
        setTreeDepth(nextTab, newDepth);
        nextTab = getNextTab(nextTab);
      }
    },

    multiselectedDepthUpdate: function(selectedTabs, newDepth, aTab) {
      newDepth = parseInt(newDepth, 10);
      let selectedIds = new Map();
      selectedTabs.forEach(function(sTab) {
        if (sTab.splitview) {
          let sibling = sTab.splitview.tabs.find(t => t != sTab);
          if (!selectedTabs.includes(sibling)) {
            selectedIds.set(sibling.getAttribute("tree-id"), sibling);
          }
        }
        selectedIds.set(sTab.getAttribute("tree-id"), sTab);
      }, this);
      selectedTabs.forEach(function(sTab) {
        if (sTab.splitview) {
          sTab = sTab.splitview;
        }
        let depthFix;
        let oldAncestorId = sTab.getAttribute("multiSelectedAncestor");
        if (oldAncestorId) {
          let newParent = selectedIds.get(oldAncestorId);
          setOpener(sTab, newParent);
          if (newParent.splitview) {
            newParent = newParent.splitview;
          }
          depthFix = parseInt(newParent.getAttribute("new-tree-depth"), 10) + 1;
          sTab.setAttribute("multiSelectedAncestorFixed", true);
          sTab.removeAttribute("multiSelectedAncestor");
        } else {
          depthFix = newDepth;
          copyOpener(sTab, aTab);
        }
        sTab.setAttribute("new-tree-depth", depthFix);
      }, this);
      selectedTabs.forEach(function(sTab) {
        if (sTab.splitview) {
          sTab = sTab.splitview;
        }
        let depthFix = sTab.getAttribute("new-tree-depth");
        if (depthFix != null) {
          let oldDepth = getTreeDepth(sTab);
          setTreeDepth(sTab, depthFix);
          if (depthFix == 0)
            removeOpener(sTab);
          sTab.removeAttribute("new-tree-depth");
          sTab.removeAttribute("dragStartPos");
          this.updateChildrenLite(sTab, oldDepth);
        }
      }, this);
    },

    tabDragStart: function(aEvent) {

      let aTab = aEvent.currentTarget;

      if (aTab.pinned) {
        return;
      }

      if (aTab.splitview) {
        aTab.splitview.addEventListener("dragend", this, true);
      }

      let selectedTabs = gBrowser.selectedTabs;
      if (selectedTabs.length > 1) {
        selectedTabs.forEach(function(sTab) {
          setCustomTabValue(sTab, "draggedFromWindow", window.docShell.outerWindowID.toString());
          sTab.removeAttribute("multiSelectedAncestorFixed");
          sTab.removeAttribute("multiSelectedAncestor");
          if (sTab.splitview) {
            sTab.splitview.setAttribute("dragStartPos", getPosition(sTab));
          } else
            sTab.setAttribute("dragStartPos", getPosition(sTab));
          if (getTreeDepth(sTab) != 0) {
            let rootTab = getRootTab(sTab);
            while (isTab(rootTab) && !multiSelected(rootTab)) {
              rootTab = getRootTab(rootTab);
            }
            if (rootTab != null) {
              if (sTab.splitview) {
                sTab.splitview.setAttribute("multiSelectedAncestor", rootTab.getAttribute("tree-id"));
              } else
                sTab.setAttribute("multiSelectedAncestor", rootTab.getAttribute("tree-id"));
            }
          }
        }, this);
      } else {
        setCustomTabValue(aTab, "draggedFromWindow", window.docShell.outerWindowID.toString());

        let targetAtt = (aTab.splitview) ? aTab.splitview : aTab;

        targetAtt.setAttribute("dragStartPos", getPosition(aTab));
        targetAtt.setAttribute("dragStartY", aEvent.clientY);


        if (aTab.hasAttribute("nestTab")) {
          if (!aTab.hasAttribute("twisted-root")) {
            aTab.setAttribute("untwist", "true");
          }
          let forced;
          this.toggleTwist(aTab, forced = true);
        }
        if (aTab.group != null) {
          targetAtt.setAttribute("wasInGroup", aTab.group.id);
        }
        if (getTreeDepth(aTab) != 0) {
          let rootTab = getRootTab(aTab);
          //should not fail if everything worked normal
          if (rootTab) {
            targetAtt.setAttribute("dragStartoldParent", rootTab.getAttribute("tree-id"));
          }
        } else
          targetAtt.setAttribute("dragStartoldParent", "");
        if (moveChildren)
          outlineTree(aTab, true);
      }
    },

    tabDragEnd: function(aEvent) {

      let aTab = aEvent.target;

      let rect = aTab.getBoundingClientRect().top;

      setTimeout(() => {
        deleteCustomTabValue(aTab, "draggedFromWindow");
      }, 500);

      let selectedTabs = gBrowser.selectedTabs;
      if (selectedTabs.length > 1) {
        selectedTabs.forEach(function(sTab) {
          setTimeout(() => {
            deleteCustomTabValue(sTab, "draggedFromWindow");
          }, 500);
        });
        aTab = selectedTabs[0];
      }

      if (aTab.splitview) {
        aTab = aTab.splitview;
      }
      if (aTab.hasAttribute("nestTab") && aTab.hasAttribute("twisted-root") && gBrowser.selectedTab.hasAttribute("hidden-child")) {
        // end of nest drag, make sure selected Tab is not hidden
        gBrowser.selectedTab.removeAttribute("hidden-child");
        deleteCustomTabValue(gBrowser.selectedTab, "hidden-child");
      }

      let previousTab = aTab.previousSibling;
      if (previousTab && previousTab.splitViewId) {
        previousTab = previousTab.tabs[0];
      }
      let oldDepth = getTreeDepth(aTab);

      while (previousTab && (isHidden(previousTab) || multiSelected(previousTab))) {
        previousTab = getPreviousTab(previousTab);
      }

      let nextTab = getNextTab(aTab);

      while (nextTab && (isHidden(nextTab) || multiSelected(nextTab))) {
        nextTab = getNextTab(nextTab);
      }

      if (previousTab) {
        let rectPrv = previousTab.getBoundingClientRect().top;
        // Stop case where wrong previousTab is set
        // previous is actually under
        // Internal (drag-and-drop) bug?
        if (rectPrv > rect || previousTab.pinned) {
          previousTab = null;
        }
        // make sure drag to pin area doesn't change tree depth too
      }

      let previousPosition = parseInt(aTab.getAttribute("dragStartPos"), 10);
      let oldParent = aTab.getAttribute("dragStartoldParent");
      aTab.removeAttribute("dragStartoldParent");

      let wasInGroup = aTab.getAttribute("wasInGroup");
      aTab.removeAttribute("wasInGroup");

      let currentPosition = getPosition(aTab);
      let childrenCount = 0;
      let insideMove = false;
      if (previousPosition != currentPosition) {
        if (isTab(previousTab)) {
          let outlineStyle = previousTab.querySelector(".tab-background");
          if (outlineStyle != null && outlineStyle.style.outline.toString() === "red solid 1px")
            insideMove = true;
        }
        removeTreeOutline(previousPosition, aTab);
        childrenCount = removeTreeOutline(currentPosition, aTab);
      } else outlineTree(aTab, false);

      if (aTab.pinned) {
        return;
      }

      let tabHeight = (Services.prefs.getPrefType("treeTabs.tabHeight") != 32) ? 30 :
        parseInt(Services.prefs.getStringPref("treeTabs.tabHeight"), 10);

      // Window not maximized/titlebar enabled
      let mainWindow = document.getElementById("main-window");
      let mainWindowExtra = (mainWindow != null) ? mainWindow.screenY : 0;
      if (mainWindowExtra == 0) {
        mainWindowExtra = window.screenY;
      }

      if (aTab.hasAttribute("dragStartY")) {
        // Prevent small accidental drag events from changing the tree structure
        let dragStartY = parseInt(aTab.getAttribute("dragStartY"), 10);
        aTab.removeAttribute("dragStartY");
        let dragDistance = aEvent.clientY - dragStartY - mainWindowExtra;
        debugMsg("dragDistance: " + dragDistance);
        if ((dragDistance < 0 && dragDistance > -7) || (dragDistance >= 0 && dragDistance < 7)) {
          if ((dragDistance > 0 && dragDistance < 7 + tabHeight / 3 - 10) || (dragDistance <= 0 && dragDistance > -7 - tabHeight / 3 + 10))
            return;
        }
      }

      //temp hack 
      if (childrenCount > 1 && !insideMove) {
        let childMargin = tryToGetComputedStyle(nextTab, "margin-top", 0);
        childMargin = parseInt(childMargin, 10);
        let shelfMargin = tryToGetComputedStyle(aTab, "margin-top", 0);
        shelfMargin = parseInt(shelfMargin, 10);
        childrenCount = (childrenCount - 1) * (aTab.offsetHeight + childMargin) + shelfMargin;
      } else {
        childrenCount = 0;
      }

      let offsetY = aEvent.offsetY - mainWindowExtra - childrenCount;
      if (aTab.splitViewId) {
        let rootTabTopMargin = getPref("treeTabs.rootTabTopMargin");
        if (rootTabTopMargin != null) {
          offsetY = parseInt(rootTabTopMargin, 10) + offsetY;
        }
      }
      //....
      if (moveChildren) {
        while (isTab(nextTab) && getTreeDepth(nextTab) > oldDepth) {
          nextTab = getNextTab(nextTab);
        }
      }

      let newDepth = -1;
      let previousTabDepth = null;
      let nextTabDepth = null;
      let shouldUpdateChildren = false;

      if (isTab(previousTab)) {
        previousTabDepth = getTreeDepth(previousTab);
        if (previousTab.group) {
          if (previousTab.group.collapsed) {
            // don't add as child when dragged in collapsed group
            previousTabDepth = null;
          } else if (wasInGroup != previousTab.group.id.toString() && previousTab.group.tabs.length > 1 && previousTab.group.tabs[previousTab.group.tabs.length - 2] === previousTab) {
            // make it harder to add as child
            // when dragged in group bottom
            offsetY = offsetY + tabHeight + 2;
          }
        }
      }
      if (isTab(nextTab)) {
        nextTabDepth = getTreeDepth(nextTab);
      }

      let calcDistance = tabHeight / 1.4 - 8;

      if (calcDistance < -4) {
        calcDistance = -4;
      }
      debugMsg("offsetY: " + offsetY + ", calcDistance: " + calcDistance);
      //Case -1: Out of window drag do nothing
      if (offsetY < (tabHeight * -1)) {
        return;
      }

      //Case 0: Dropped inside a tab -> Set tab as parent
      if (previousTabDepth != null && offsetY < calcDistance) {
        //Tab was already direct parent -> Swap
        let isAlreadyParent = (!multiSelected(aTab) && oldParent != "" &&
            oldParent === previousTab.getAttribute("tree-id")) && !previousTab.hasAttribute("nestTab") ?
          true : false;
        if (isAlreadyParent) {
          if (aTab.splitViewId == null) {
            skipNextMoveCheck(aTab);
            gBrowser.moveTabAfter(aTab, previousTab);
            removeSkipNextMoveCheck(aTab);
            skipNextMoveCheck(previousTab);
            gBrowser.moveTabTo(previousTab, {
              tabIndex: currentPosition
            });
            removeSkipNextMoveCheck(previousTab);
            setTreeDepth(previousTab, oldDepth);
            setTreeDepth(aTab, previousTabDepth);
            if (aTab.hasAttribute("twisted-root")) {
              unsetAsTwistedRoot(aTab);
              previousTab.setAttribute("twisted-root", true);
              setCustomTabValue(previousTab, "twisted-root", 'true');
              restoreCount(previousTab)
            }
            //dirty swap
            let oldTreeId = aTab.getAttribute("tree-id");
            setTabTreeID(aTab, previousTab.getAttribute("tree-id"));
            setTabTreeID(previousTab, oldTreeId);
            copyOpener(aTab, previousTab);
            setOpener(previousTab, aTab);
            return;
          }
        }
        newDepth = previousTabDepth + 1;
        setOpener(aTab, previousTab);
        shouldUpdateChildren = true;
        //Unravel twisted root if new parent tree is hidden
        if (previousTab.hasAttribute("twisted-root")) {
          this.toggleTwist(previousTab);
        }
      } else {
        //Case 1: Dropped at the bottom border of tab
        // Move at the end of a tree and become simpling
        if (previousTabDepth != null && offsetY < (calcDistance * 2) && (nextTabDepth < previousTabDepth || nextTabDepth == null)) {
          newDepth = previousTabDepth;
          shouldUpdateChildren = true;
          if (newDepth != 0) copyOpener(aTab, previousTab);
        }
        //Case 2: Dropped under a tab with space between
        // Don't stick, became a zero depth root
        else if ((nextTabDepth == null || nextTabDepth == 0) && offsetY > (calcDistance + 7)) {
          newDepth = 0;
          shouldUpdateChildren = true;
        } else if (previousTabDepth != null && offsetY > (calcDistance * 2) && (nextTabDepth < previousTabDepth || nextTabDepth == null)) {
          newDepth = (nextTabDepth == null) ? 0 : previousTabDepth - 1;
          shouldUpdateChildren = true;
        }

      }

      if (aTab.hasAttribute("nestTab") && aTab.hasAttribute("untwist")) {
        aTab.removeAttribute("untwist");
        // setTimeout(() => {
        //   if(aTab.hasAttribute("twisted-root")){
        //     this.toggleTwist(aTab);
        //   }
        // }, 100);
      }

      //Case 3: None of the above
      if (newDepth == -1) {
        aTab.removeAttribute("dragStartPos");
        return;
      }

      if (selectedTabs.length > 1) {
        //Multiple selected tabs
        shouldUpdateChildren = false;
        this.multiselectedDepthUpdate(selectedTabs, newDepth, aTab);
      } else {
        aTab.removeAttribute("dragStartPos");
        setTreeDepth(aTab, newDepth);
        if (newDepth == 0) {
          removeOpener(aTab);
        }
      }
      if (shouldUpdateChildren) {
        this.updateChildrenLite(aTab, oldDepth);
      }
    },

    tabGroupUngroup: function(aEvent) {
      debugMsg("tabGroupUngroup");
      let tabs = aEvent.target.tabs;
      tabs.forEach(function(sTab) {
        skipNextMoveCheck(sTab);
      });
    },

    newGroupCreation: function(aTab, prevPosition, newPosition) {
      window.gBrowser.selectedTabs.forEach(function(sTab) {
        sTab.setAttribute("groupCreationSkip", "true");
        let sTabtreeDepth = getTreeDepth(sTab);

        let nextChild = getNextTab(sTab);
        if (sTab === aTab) {
          let possibleChildIndex = (prevPosition >= newPosition) ?
            prevPosition + 1 : prevPosition;
          nextChild = gBrowser.tabs[possibleChildIndex];
        }
        if (nextChild === aTab) {
          nextChild = getNextTab(nextChild);
        }
        while (nextChild) {
          childDepth = getTreeDepth(nextChild);
          if (childDepth == null || childDepth <= sTabtreeDepth) {
            break;
          }
          if (multiSelected(nextChild)) {
            nextChild.setAttribute("skipGroupDepthUpdate", "true");
          }
          nextChild = getNextTab(nextChild);
          if (nextChild === aTab) {
            nextChild = getNextTab(nextChild);
          }
        }
      }, this);
      aTab.removeAttribute("groupCreationSkip");
      aTab.removeAttribute("skipGroupDepthUpdate");
    },

    checkForInsideCollapsedTreeMove: function(aTab, aTabTreeId, tabOriginalDepth, forceMultiselected, prevPosition, nextTab, groupMove = null) {
      if (isTab(nextTab) && nextTab.hasAttribute("hidden-child") &&
        aTabTreeId != nextTab.getAttribute("hidden-child-rootID")) {
        let newPosition = nextTab;
        while (nextTab && nextTab.hasAttribute("hidden-child")) {
          newPosition = nextTab;
          nextTab = getNextTab(nextTab);
        }
        debugMsg("illegal_move_2");
        if (groupMove == null) {
          skipNextMoveCheck(aTab);
          gBrowser.moveTabAfter(aTab, newPosition, false);
          removeSkipNextMoveCheck(aTab);
          if (getPosition(aTab) == gBrowser.tabs.length - 1)
            setTreeDepth(aTab, '0');
          this.updateChildrenFromIndex(aTab, prevPosition, getPosition(aTab), tabOriginalDepth, false, forceMultiselected);
          let untTwistTreeTab = newPosition;
          let seen = new Set();
          while (true) {
            // Find the collapsed trees, the tab moved in and
            // untwist them
            if (untTwistTreeTab == null || !untTwistTreeTab.hasAttribute("hidden-child")) {
              break;
            }

            let rootId = untTwistTreeTab.getAttribute("hidden-child-rootID");
            if (rootId == null) {
              break;
            }
            let root = this.tabsIds.get(rootId);
            if (root == null || seen.has(root) || root === aTab) {
              break;
            }
            seen.add(root);
            // Only if moved inside the tree
            // if it became sibling to a collapsed root don't untwist it
            if (getTreeDepth(root) < getTreeDepth(aTab))
              this.toggleTwist(root);
            untTwistTreeTab = root;
          }
          return true;
        } else {
          groupMove.tabs.forEach(function(gTab) {
            skipNextMoveCheck(gTab);
          });
          nativeTreeTabs.moveTabsAfter(groupMove.tabs, newPosition);
          groupMove.tabs.forEach(function(gTab) {
            removeSkipNextMoveCheck(gTab);
          });
          return true;
        }
      }
      return false;
    },

    checkForPanelOverStep: function(aTab, prevPosition, tabOriginalDepth, group) {
      if (group == false && aTab.group && aTab.group.tabs.length == 1) {
        group = true;
      }
      let aTabPanelId = (aTab.splitViewId != null) ? aTab.tabs[0].getAttribute("panel-id") : aTab.getAttribute("panel-id");
      let actualNext = getNextTab(aTab);
      if (isTab(actualNext) && actualNext.hasAttribute("tabPanel-hidden")) {
        let nextInPanel = window.gBrowser.tabContainer.findNextTab(aTab, {
          direction: 1,
          wrap: false,
          filter: tab => tab.getAttribute("panel-id") === aTabPanelId && !tab.pinned,
        });
        if (nextInPanel) {
          if (group) {
            let tabToMoves = aTab.group;
            tabToMoves.tabs.forEach(function(mTab) {
              skipNextMoveCheck(mTab);
            }, this);
            nativeTreeTabs.moveTabBefore(tabToMoves, nextInPanel);
            tabToMoves.tabs.forEach(function(mTab) {
              removeSkipNextMoveCheck(mTab);
            }, this);
          } else {
            skipNextMoveCheck(aTab);
            nativeTreeTabs.moveTabBefore(aTab, nextInPanel);
            setTreeDepth(aTab, 0);
            removeSkipNextMoveCheck(aTab);
            this.updateChildrenFromIndex(aTab, prevPosition, getPosition(aTab), tabOriginalDepth);
          }
          debugMsg("illegal_move_3");
          return true;
        }
      }
      let actualPrevious = getPreviousTab(aTab);
      if (isTab(actualPrevious) && actualPrevious.hasAttribute("tabPanel-hidden")) {
        let previousnPanel = window.gBrowser.tabContainer.findNextTab(aTab, {
          direction: -1,
          wrap: false,
          filter: tab => tab.getAttribute("panel-id") === aTabPanelId && !tab.pinned,
        });
        if (previousnPanel) {
          if (group) {
            let tabToMoves = aTab.group;
            tabToMoves.tabs.forEach(function(mTab) {
              skipNextMoveCheck(mTab);
            }, this);
            nativeTreeTabs.moveTabAfter(tabToMoves, previousnPanel);
            tabToMoves.tabs.forEach(function(mTab) {
              removeSkipNextMoveCheck(mTab);
            }, this);
          } else {
            skipNextMoveCheck(aTab);
            nativeTreeTabs.moveTabAfter(aTab, previousnPanel);
            removeSkipNextMoveCheck(aTab);
            this.updateChildrenFromIndex(aTab, prevPosition, getPosition(aTab), tabOriginalDepth);
          }
          return true;
        }
      }
      return false;
    },

    recTraverseTree: function(aTab, aTabDepth, currentRootDepth) {
      let nextTab = getNextTab(aTab);
      while (isTab(nextTab)) {
        let nextDepth = getTreeDepth(nextTab);
        if (nextDepth == null || nextDepth < aTabDepth) {
          return nextTab;
        } else if (nextDepth === aTabDepth) {
          copyOpener(nextTab, aTab);
          setTreeDepth(nextTab, currentRootDepth);
          nextTab = getNextTab(nextTab);
        } else {
          setOpener(nextTab, getPreviousTab(nextTab));
          setTreeDepth(nextTab, currentRootDepth + 1);
          nextTab = this.recTraverseTree(nextTab, nextDepth, currentRootDepth + 1);
        }
      }
      return null;
    },

    checkTreeSplit: function(aTab, aEvent) {

      let inGroup = (aTab.group && aEvent.detail.previousTabState.tabGroupId === aEvent.detail.currentTabState.tabGroupId) ? true : false;

      if (inGroup) {
        //Check if group moved over hidden tabs
        if (this.checkForPanelOverStep(aTab, 0, 0, true)) {
          return;
        }
        let previousTab = aTab.group.previousSibling;
        if (previousTab && previousTab.splitViewId) {
          previousTab = previousTab.tabs[1];
        }
        if (isTab(previousTab) && !previousTab.hasAttribute("tabPanel-hidden") && previousTab.group != aTab.group) {
          let nextTab = aTab.group.nextSibling;
          if (nextTab && nextTab.splitViewId != null) {
            nextTab = nextTab.tabs[0];
          }
          //Check if moved inside a tree ( Split tree )
          //Create new zero level depth roots from subtrees
          while (isTab(nextTab) && !nextTab.hasAttribute("tabPanel-hidden")) {
            let nextDepth = getTreeDepth(nextTab);
            if (!isTab(nextTab) || nextDepth === 0) {
              break;
            }
            removeOpener(nextTab);
            setTreeDepth(nextTab, 0);
            nextTab = this.recTraverseTree(nextTab, nextDepth, 0);
          }
        }
      }
    },

    //Adjust depth level according to previous and next
    // (up and down) tab levels
    // *if they exist
    tabMove: function(aTab, aEvent) {

      let prevPosition = aEvent.detail.previousTabState.tabIndex;
      let newPosition = aEvent.detail.currentTabState.tabIndex;

      //Tab Group label drag, skip updating
      // tabs inside the group
      if (aTab.hasAttribute("tabGroupDrag")) {
        aTab.removeAttribute("tabGroupDrag");
        if (aTab.group != null) {
          if (prevPosition > newPosition) {
            if (aTab.group.tabs.indexOf(aTab) === aTab.group.tabs.length - 1) {
              //illegal 2
              if (this.checkForInsideCollapsedTreeMove(aTab, -1, 0, false, 0, getNextTab(aTab.group), aTab.group))
                return;
              this.checkTreeSplit(aTab, aEvent);
            }
          } else {
            if (aTab.group.tabs.indexOf(aTab) === 0) {
              //illegal 2
              if (this.checkForInsideCollapsedTreeMove(aTab, -1, 0, false, 0, getNextTab(aTab.group), aTab.group))
                return;
              this.checkTreeSplit(aTab, aEvent);
            }
          }
          return;
        }
      }

      //Skip update
      if ((aTab.hasAttribute("skipMoveForced"))) {
        removeSkipNextMoveCheck(aTab);
        return;
      }

      let telemetrySource = (aEvent.detail.metricsContext) ? aEvent.detail.metricsContext.telemetrySource : aEvent.detail.telemetrySource;

      //for pinned tabs only fix the Panel overstep (only possible with context menu +> move tab to start/end)
      if (aTab.pinned) {
        let panelId = aTab.getAttribute("panel-id");
        if (panelId) {
          let dir = (prevPosition > newPosition) ? 1 : -1;
          setTimeout(() => {
            if (correctPinnedTabLocationAccordingToPanelId(aTab, panelId, dir))
              debugMsg("illegal_move_3_pinned");
          }, 1);
        }
        if (aTab.globalPinned) {
          const previousTab = getPreviousTab(aTab);
          if (previousTab && !previousTab.globalPinned) {
            moveTabBeforeNormalPinnedTabs(aTab);
          }
        }
        return;
      }

      if (aTab.splitview) {
        if (aTab.splitview.tabs[1] == aTab)
          return;
        aTab = aTab.splitview;
      }

      let forceMultiselected = false;
      //Multiple selected case
      if (multiSelected(aTab)) {
        if (aEvent.detail.previousTabState.tabGroupId && !aEvent.detail.currentTabState.tabGroupId && telemetrySource != "drag") {
          forceMultiselected = true;
        }

        if (aTab.hasAttribute("multiSelectedAncestorFixed")) {
          aTab.removeAttribute("multiSelectedAncestorFixed");
          return;
        }
        if (aTab.hasAttribute("multiSelectedAncestor")) {
          let ancestorId = aTab.getAttribute("multiSelectedAncestor").toString();
          // aTab.removeAttribute("multiSelectedAncestor");
          let ancestorArray = gBrowser.selectedTabs.slice();
          ancestorArray.forEach(function(sTab) {
            if (sTab.splitview) {
              let sibling = sTab.splitview.tabs.find(t => t != sTab);
              if (!ancestorArray.includes(sibling)) {
                ancestorArray.push(sibling);
              }
            }
          }, this);
          let ancestor = ancestorArray.find(x => x.getAttribute("tree-id").toString() === ancestorId);
          setOpener(aTab, ancestor);
          let depthFix = getTreeDepth(ancestor) + 1;
          setTreeDepth(aTab, depthFix);
          return;
        }
      }

      let tabOriginalDepth = getTreeDepth(aTab);

      //Multiselected group creation keep tree structure
      if (!aEvent.detail.previousTabState.tabGroupId && aEvent.detail.currentTabState.tabGroupId &&
        telemetrySource != "drag" && multiSelected(aTab)) {
        if (!aTab.hasAttribute("groupCreationSkip")) {
          //First tab seen, prepare the others
          this.newGroupCreation(aTab, prevPosition, newPosition);
          //Remove so it can update child depth in updateChildrenFromIndex
          gBrowser.removeFromMultiSelectedTabs(aTab);
          setTreeDepth(aTab, 0);
          this.updateChildrenFromIndex(aTab, prevPosition, newPosition, tabOriginalDepth, true, true);
          return;
        } else {
          aTab.removeAttribute("groupCreationSkip");
          if (aTab.hasAttribute("skipGroupDepthUpdate")) {
            //tab ancestor will be in the new group
            aTab.removeAttribute("skipGroupDepthUpdate");
            this.updateChildrenFromIndex(aTab, prevPosition, newPosition, tabOriginalDepth, true);
            return;
          } else {
            setTreeDepth(aTab, 0);
            this.updateChildrenFromIndex(aTab, prevPosition, newPosition, tabOriginalDepth, true, true);
            return;
          }
        }
      }

      let inGroup = (aTab.group) ? true : false;
      let previousTab = getPreviousTab(aTab);
      let nextTab = (aTab.splitview) ? getNextTab(aTab.splitview) : getNextTab(aTab);
      let aTabTreeId = (aTab.splitViewId != null) ? aTab.tabs[0].getAttribute("tree-id") : aTab.getAttribute("tree-id");

      //illegal move
      // twisted root tab moved under its own hidden tree
      if (aTab.hasAttribute("twisted-root")) {
        if (isTab(previousTab) && previousTab.hasAttribute("hidden-child") &&
          previousTab.getAttribute("hidden-child-rootID") === aTabTreeId) {

          if (!isTab(nextTab) || !nextTab.hasAttribute("hidden-child") ||
            nextTab.getAttribute("hidden-child-rootID") !== aTabTreeId) {
            debugMsg("illegal_move_1_under_all");
            this.updateChildrenFromIndex(aTab, prevPosition, newPosition, tabOriginalDepth, false, forceMultiselected);
            return;
          }

          skipNextMoveCheck(aTab);
          gBrowser.moveTabBefore(aTab, gBrowser.tabs[prevPosition]);
          removeSkipNextMoveCheck(aTab);
          debugMsg("illegal_move_1");
          return;
        }
      }
      //illegal 2
      // tab moved inside a hidden tree
      if (this.checkForInsideCollapsedTreeMove(aTab, aTabTreeId, tabOriginalDepth, forceMultiselected, prevPosition, nextTab))
        return;

      //illegal 3 (move on other Tab Panel)
      if (this.checkForPanelOverStep(aTab, prevPosition, tabOriginalDepth, false)) {
        return;
      }

      //Used for drop under last position in tab strip
      // dragend will overwrite this if (case 0,1,2 happens)
      if (telemetrySource == "drag" && (newPosition == gBrowser.tabs.length - 1 || (isTab(nextTab) && nextTab.hasAttribute("tabPanel-hidden")))) {
        setTreeDepth(aTab, '0');
        this.updateChildrenFromIndex(aTab, prevPosition, newPosition, tabOriginalDepth, false, forceMultiselected);
        return;
      }

      //Ignore hidden tabs and tabs selected to move 
      while (previousTab && (previousTab.hasAttribute("hidden-child") || multiSelected(previousTab))) {
        previousTab = getPreviousTab(previousTab);
      }
      while (nextTab && (nextTab.hasAttribute("hidden-child") || multiSelected(nextTab))) {
        nextTab = getNextTab(nextTab);
      }
      if (previousTab && previousTab.hasAttribute("tabPanel-hidden")) {
        previousTab = null;
      }
      if (nextTab && nextTab.hasAttribute("tabPanel-hidden")) {
        nextTab = null;
      }

      // We don't care for tabs outside the group if the tab is grouped.
      // We also don't count group tabs if we are outside of the group.
      if (isTab(previousTab) && previousTab.group != aTab.group) {
        previousTab = null;
      }
      if (isTab(nextTab) && nextTab.group != aTab.group) {
        nextTab = null;
      }

      if (inGroup && telemetrySource == "drag" && nextTab == null) {
        // dragged into collapsed group
        // make it a new root 
        previousTab = null;
      }
      let newDepth = getTreeDepth(aTab);
      let previousTabDepth;
      let copyOpenerCheck;
      if (isTab(previousTab)) {
        previousTabDepth = getTreeDepth(previousTab);
        newDepth = previousTabDepth;
        let newOpener = previousTab;
        if (isTab(nextTab)) {
          let nextTabDepth = getTreeDepth(nextTab);
          if (nextTabDepth > previousTabDepth) {
            newDepth = nextTabDepth;
            newOpener = nextTab;
          }
        }
        copyOpenerCheck = newOpener;
      } else {
        newDepth = 0;
        removeOpener(aTab);
      }
      let oldDepth = getTreeDepth(aTab);
      if (oldDepth != newDepth) {
        if (prevPosition < newPosition && previousTabDepth != null && previousTabDepth > oldDepth && this.checkMoveUnderOwnTree(aTab, prevPosition, newPosition, tabOriginalDepth)) {
          if (nextTab && getTreeDepth(nextTab) > previousTabDepth) {
            //set first child, as parent, and take its place
            this.updateChildrenFromIndex(aTab, prevPosition, newPosition, tabOriginalDepth, false, forceMultiselected);
            setTreeDepth(aTab, previousTabDepth);
            setOpener(aTab, previousTab);
            if (isTab(previousTab)) {
              previousTabDepth = getTreeDepth(previousTab);
              if (telemetrySource != "drag" && previousTab.hasAttribute("twisted-root") && previousTabDepth < newDepth) {
                this.toggleTwist(previousTab);
              }
            }
            return;
          }
          //skip case, move under own children (all of them)
        } else {
          if (copyOpenerCheck != null) {
            copyOpener(aTab, copyOpenerCheck);
          }
          setTreeDepth(aTab, newDepth);
        }
      }

      //Update children
      this.updateChildrenFromIndex(aTab, prevPosition, newPosition, tabOriginalDepth, false, forceMultiselected);

      //If aTab became child of twisted tab then unravel it
      if (isTab(previousTab)) {
        previousTabDepth = getTreeDepth(previousTab);
        if (telemetrySource != "drag" && previousTab.hasAttribute("twisted-root") && previousTabDepth < newDepth) {
          this.toggleTwist(previousTab);
        }
      }
    },

    tabGroupDrag: function(target) {
      let tabgroup = target;
      let startDrag = function(aEvent) {
        tabgroup.removeEventListener("dragstart", startDrag, true);
        tabgroup.tabs.forEach(function(aTab) {
          aTab.setAttribute("tabGroupDrag", "true");
          setCustomTabValue(aTab, "draggedFromWindow", window.docShell.outerWindowID.toString());
        }, this);
        tabgroup.addEventListener("dragend", finisheDrag, true);
      };
      let finisheDrag = function(aEvent) {
        tabgroup.removeEventListener("dragend", finisheDrag, true);
        tabgroup.tabs.forEach(function(aTab) {
          aTab.removeAttribute("tabGroupDrag");
          setTimeout(() => {
            if (getCustomTabValue(aTab, "draggedFromWindow") == window.docShell.outerWindowID.toString()) {
              deleteCustomTabValue(aTab, "draggedFromWindow");
            }
          }, 1000);
        }, this);
      };

      tabgroup.addEventListener("dragstart", startDrag, true);
    },

    markTrueSelectedTab: function(aEvent) {

      if (aEvent.button !== 0 || aEvent.ctrlKey || aEvent.shiftKey || aEvent.altKey || aEvent.metaKey) {
        return;
      }

      //Ignore clicks on buttons
      if (getClosest(aEvent.target, '.tab-audio-button, .tab-close-button, .tab-note-icon,.tab-media-button, [role="button"]')) {
        return;
      }

      const aTab = getClosest(aEvent.target, ".tabbrowser-tab");
      if (!aTab) {
        return;
      }

      const mouseDownTime = performance.now();
      let toReturn = false;

      if (getClosest(aEvent.target, ".tab-icon-stack") && SidebarController._sidebarMain.expanded) {
        //Makes favicon/twisty click to not activate tab
        // (if not ancestor)
        let nextTab = getNextTab(aTab);
        if (aTab.splitview) {
          if (aTab.splitview.firstChild != aTab)
            return;
          nextTab = getNextTab(aTab.splitview);
        }
        if (nextTab && getTreeDepth(nextTab) > getTreeDepth(aTab) && !checkIfIsAncestor(gBrowser.selectedTab, aTab)) {
          aEvent.stopPropagation();
          toReturn = true;
        }
      }

      // normally this is only for non-selected tabs
      // selected tab is passed for the flip active on click 
      this.allowDraggingWithoutActivatingTabs(aTab, toReturn, mouseDownTime);

    },

    allowDraggingWithoutActivatingTabs: function(aTab, toReturn, mouseDownTime) {

      if (!aTab.selected && this.noSwitchOnTabDrag.value) {
        aTab._unselectable = true;
      }
      const wasActive = aTab.selected;

      const originalSelectedTab = gBrowser.selectedTab;
      let mouseMoveDistance = 0;
      let released = false;

      // document is used instead of tab 
      // to catch splitview events too
      document.addEventListener("mousemove", handleMouseMove, true);
      document.addEventListener("mouseup", handleMouseUp, true);
      document.addEventListener("dragend", handleMouseUp, true);

      function handleMouseMove(aEvent) {
        if (!released) {
          mouseMoveDistance++;
        }
      }

      function handleMouseUp(aEvent) {
        delete aTab._unselectable;
        if (!toReturn && !released) {
          if (aEvent.type == "mouseup") {
            if (wasActive) {
              nativeTreeTabs.previousSwitch(aEvent);
            } else if (nativeTreeTabs.noSwitchOnTabDrag.value) {
              gBrowser.selectedTab = aTab;
            }
          } else if (nativeTreeTabs.noSwitchOnTabDrag.value) {
            const mouseUpTime = performance.now() - mouseDownTime;
            if (mouseMoveDistance == null) {
              mouseMoveDistance = 0;
            }
            if ((mouseUpTime < 100 && mouseMoveDistance < 5) || (mouseMoveDistance < 3 && mouseUpTime < 150)) {
              gBrowser.selectedTab = aTab;
            }
          }
          mouseMoveDistance = null;
        }
        released = true;
        document.removeEventListener("mousemove", handleMouseMove, true);
        document.removeEventListener("mouseup", handleMouseUp, true);
        document.removeEventListener("dragend", handleMouseUp, true);
      }
    },

    clearHoverTabs: function() {
      if (nativeTreeTabs.allowHoverTabsClear) {
        if (this.hoverTabs.length > 0) {
          this.hoverTabs.forEach((aTab) => {
            aTab.removeAttribute("multiselected");
          });
          nativeTreeTabs.hoverTabs = [];
        }
      }
      const tabPreviewPanel = document.getElementById("tab-preview-panel");
      if (tabPreviewPanel) {
        tabPreviewPanel.style.removeProperty("display");
      }
    },

    getHoverTabsSorted: function() {
      return gBrowser.tabs.filter(t => t.multiselected);
    },

    hoverSelectTabs: function(aEvent) {
      //Select tabs with right click mousedown hover over tabs
      if (aEvent.button !== 2 || aEvent.ctrlKey || aEvent.shiftKey || aEvent.altKey || aEvent.metaKey) {
        return;
      }

      let tabContextMenu = document.getElementById("tabContextMenu");
      let previousOver;
      let ogTab = getClosest(aEvent.target, ".tabbrowser-tab");
      if (!ogTab) return;
      let prevDelta = 0;
      let ogout = true;

      const tabPreviewPanel = document.getElementById("tab-preview-panel");

      let handleMouseMove = function(aEvent) {
        if (ogout) {
          nativeTreeTabs.allowHoverTabsClear = true;
          nativeTreeTabs.clearHoverTabs(null, true);
          nativeTreeTabs.allowHoverTabsClear = false;
          addToHoverTabs(ogTab);
          ogout = false;
          if (tabPreviewPanel) {
            tabPreviewPanel.style.display = "none"
          }
        }
        if (aEvent.ctrlKey || aEvent.shiftKey || aEvent.altKey || aEvent.metaKey) {
          return;
        }
        let aTab = getClosest(aEvent.target, ".tabbrowser-tab");
        if (!aTab || aTab.pinned) {
          if (getClosest(aEvent.target, "sidebar-main") == null) {
            document.removeEventListener("mousemove", handleMouseMove);
          }
          return;
        }
        if (previousOver != aTab || (prevDelta * aEvent.movementY < 0)) {
          previousOver = aTab
          if (aTab == ogTab) {
            if (nativeTreeTabs.hoverTabs.length > 1) {
              for (let i = nativeTreeTabs.hoverTabs.length - 1; i >= 1; i--) {
                nativeTreeTabs.hoverTabs[i].removeAttribute("multiselected", "");
              }
              nativeTreeTabs.hoverTabs.length = 1;
            }
          } else if (nativeTreeTabs.hoverTabs.includes(aTab)) {
            let index;
            if (aTab.splitview && aTab.splitview.tabs.length > 1 && nativeTreeTabs.hoverTabs.includes(aTab.splitview.tabs[0]) && nativeTreeTabs.hoverTabs.includes(aTab.splitview.tabs[1])) {
              aTab.splitview
              index = Math.min(nativeTreeTabs.hoverTabs.indexOf(aTab.splitview.tabs[0]), nativeTreeTabs.hoverTabs.indexOf(aTab.splitview.tabs[1]));
            } else {
              index = nativeTreeTabs.hoverTabs.indexOf(aTab);
            }
            for (let i = nativeTreeTabs.hoverTabs.length - 1; i >= index; i--) {
              nativeTreeTabs.hoverTabs[i].removeAttribute("multiselected", "");
            }
            nativeTreeTabs.hoverTabs.length = index;

          } else if (!nativeTreeTabs.hoverTabs.includes(aTab)) {
            let lastAdded = getPosition(nativeTreeTabs.hoverTabs[nativeTreeTabs.hoverTabs.length - 1]);
            if (getPosition(aTab) < getPosition(ogTab)) {
              for (let i = lastAdded - 1; i >= getPosition(aTab); i--) {
                let t = gBrowser.tabs[i];
                addToHoverTabs(t);
              }
            } else {
              for (let i = lastAdded + 1; i <= getPosition(aTab); i++) {
                let t = gBrowser.tabs[i];
                addToHoverTabs(t);
              }
            }
          }
        }
        prevDelta = aEvent.movementY;
      }

      let clearOnClick = function(aEvent) {
        if (aEvent.button == 0 &&
          getClosest(aEvent.target, "menupopup") == null && getClosest(aEvent.target, "panel") == null &&
          (getClosest(aEvent.target, "tab") == null || !getClosest(aEvent.target, "tab").hasAttribute("multiselected"))) {
          setTimeout(() => {
            nativeTreeTabs.clearHoverTabs(null, true);
          }, 200);
        } else {
          setTimeout(() => {
            nativeTreeTabs.clearHoverTabs(null, true);
          }, 200);
        }
        document.removeEventListener("mouseup", clearOnClick);
        document.removeEventListener("mousedown", removeAndClear, true);
        document.removeEventListener("dragend", clearOnClick);
      }

      let removeAndClear = function(aEvent) {
        if (aEvent.button == 2) {
          setTimeout(() => {
            nativeTreeTabs.clearHoverTabs(null, true);
          }, 200);
          document.removeEventListener("mouseup", clearOnClick);
          document.removeEventListener("dragend", clearOnClick);
          document.removeEventListener("mousedown", removeAndClear, true);
        }
      }

      let handleMouseUp = function(aEvent) {
        if (aEvent.button == 2) {
          document.removeEventListener("mousemove", handleMouseMove);
          document.removeEventListener("mouseup", handleMouseUp);
          if (nativeTreeTabs.hoverTabs.length < 2 && (gBrowser.selectedTabs == null || gBrowser.selectedTabs.length < 2)) {
            nativeTreeTabs.allowHoverTabsClear = true;
            nativeTreeTabs.clearHoverTabs(null, true);
            return;
          }
          nativeTreeTabs.allowHoverTabsClear = false;
          document.addEventListener("mouseup", clearOnClick);
          document.addEventListener("dragend", clearOnClick);
          document.addEventListener("mousedown", removeAndClear, true);
          previousOver = null;
          setTimeout(() => {
            nativeTreeTabs.allowHoverTabsClear = true;
          }, 150);
        }
      };

      document.addEventListener("mousemove", handleMouseMove);
      document.addEventListener("mouseup", handleMouseUp);
    },

    selectTreeOnFaviconContext: function(aEvent) {
      //Select a tab + the tree under it with right click on favicon
      if (aEvent.button !== 2 || aEvent.ctrlKey || aEvent.shiftKey || aEvent.altKey || aEvent.metaKey) {
        return;
      }
      // prone to break.
      // this should run before the context
      // menu open, so allow the event to
      // continue, if it fails, add code
      // to open the menu manually
      // and prevent the event
      // for version <=163 it works

      // aEvent.preventDefault();
      // aEvent.stopImmediatePropagation();


      let ogTab = getClosest(aEvent.target, ".tabbrowser-tab");
      if (!ogTab || ogTab.pinned) return;

      // highjack the hovertabs method
      // could probably be remade
      // using TabContextMenu.contextTabs ?

      nativeTreeTabs.allowHoverTabsClear = false;

      addToHoverTabs(ogTab);

      let nextTab = getNextTab(ogTab);
      let treeDepth = getTreeDepth(ogTab);

      while (nextTab) {
        // and the descendants as context menu targets
        let nextTabTreeDepth = getTreeDepth(nextTab);
        if (nextTabTreeDepth == null || nextTabTreeDepth <= treeDepth) {
          break;
        }
        addToHoverTabs(nextTab);
        nextTab = getNextTab(nextTab);
      }

      let clearOnClick = function(aEvent) {
        if (aEvent.button == 0 &&
          (getClosest(aEvent.target, "tab") == null || !getClosest(aEvent.target, "tab").hasAttribute("multiselected"))) {
          setTimeout(() => {
            nativeTreeTabs.allowHoverTabsClear = true;
            nativeTreeTabs.clearHoverTabs(null, true);
            // clear multi selected
            // manually cause the browser changes
            // the selected tab, for some reason
            // (needs more investigation)
            gBrowser.selectedTabs.forEach((aTab) => {
              aTab.removeAttribute("multiselected");
            });
          }, 10);
          document.removeEventListener("click", clearOnClick);
        }
      }

      document.addEventListener("click", clearOnClick);

    },

    flipActive: function(aTab = null) {
      if (aTab == null) {
        aTab = window.gBrowser.selectedTab;
      }
      let source;
      let pSTab;
      //pick from the correct pool
      //always make sure that the tab still exists
      if (nativeTreeTabs.switchSelectedOnClickStayOnPanel.value) {
        //pick from Panel previous active tabs pool
        // also check if they change Panel
        source = nativeTreeTabs.selectedPanel.previousSelectedTab;
        pSTab = source.pop();
        let selectedPanelId = nativeTreeTabs.selectedPanel.id.toString();
        while (source.length > 0 && (pSTab == null || pSTab === aTab || !unloadedCheck(pSTab) || (!pSTab.globalPinned && pSTab.getAttribute("panel-id") != selectedPanelId) || !window.gBrowser.tabs.includes(pSTab))) {
          pSTab = source.pop();
        }
        if (pSTab && (!pSTab.globalPinned && pSTab.getAttribute("panel-id") != selectedPanelId)) {
          pSTab = null;
        }
      } else {
        source = nativeTreeTabs.previousSelectedTab;
        pSTab = source.pop();
        while (source.length > 0 && (pSTab == null || pSTab === aTab || !unloadedCheck(pSTab) || !window.gBrowser.tabs.includes(pSTab))) {
          pSTab = source.pop();
        }
      }

      if (!aTab || !aTab.selected ||
        pSTab == null || pSTab === aTab || pSTab.closing) {
        return;
      }
      gBrowser.selectedTab = pSTab;
    },

    previousSwitch: function(aEvent) {

      if (nativeTreeTabs.switchSelectedOnClick.value === false) {
        return;
      }
      //only on left click (with no modifiers)
      if (aEvent.button !== 0 || aEvent.ctrlKey || aEvent.shiftKey || aEvent.altKey || aEvent.metaKey) {
        return;
      }

      //Ignore clicks on buttons
      if (getClosest(aEvent.target, '.tab-audio-button, .tab-close-button, .tab-icon-overlay, .tab-note-icon,.tab-media-button, [role="button"]')) {
        return;
      }

      let aTab = getClosest(aEvent.target, ".tabbrowser-tab");

      if (SidebarController._sidebarMain.expanded) {
        if (getClosest(aEvent.target, ".tab-icon-stack") && !aTab.pinned) {
          return;
        }
      }
      if (aTab != null)
        nativeTreeTabs.flipActive(aTab);
    },

    tabUnpinned: function(aTab) {
      // Tab will be moved to top
      // Panel position might mismatch
      if (aTab.hasAttribute("global-pinned")) {
        unGlobalPinTab(aTab);
      }
      let nextTab = getNextTab(aTab);
      let aTabPanelId = aTab.getAttribute("panel-id");
      if (nextTab && !aTab.pinned && nextTab.getAttribute("panel-id") != aTabPanelId) {
        let nextInPanel = window.gBrowser.tabContainer.findNextTab(aTab, {
          direction: 1,
          wrap: false,
          filter: tab => tab.getAttribute("panel-id") === aTabPanelId && !tab.pinned,
        });
        if (nextInPanel) {
          skipNextMoveCheck(aTab);
          nativeTreeTabs.moveTabBefore(aTab, nextInPanel);
          setTreeDepth(aTab, 0);
          removeOpener(aTab);
          removeSkipNextMoveCheck(aTab);
          return;
        }
      }
    },

    tabSelected: function(aTab) {

      // run when tab is initialized  
      setupDynamicWatcher(aTab, '_nttInitialized', initiallizedTabSelected, [aTab], this);

      function initiallizedTabSelected(aTab) {

        //nested tabs hidden children might be show => hide it
        if (this.selectedTab && this.selectedTab != aTab && this.selectedTab.hasAttribute("hidden-child-rootID") && !this.selectedTab.hasAttribute("hidden-child")) {
          this.selectedTab.setAttribute("hidden-child", true);
          setCustomTabValue(this.selectedTab, "hidden-child", 'true');
        }

        if (this.collapseTreesAutomatically.value && this.selectedTab && this.selectedTab != aTab) {
          //collapse previous active tab tree (if different from current true)
          let previousActiveTreeRoot = getTreeRoot(this.selectedTab);
          let currentTreeRoot = getTreeRoot(aTab);
          if (currentTreeRoot != previousActiveTreeRoot) {
            if (!previousActiveTreeRoot.hasAttribute("twisted-root")) {
              this.toggleTwist(previousActiveTreeRoot);
            }
          }
        }
        if (this.collapseGroupsAutomatically.value && this.selectedTab && this.selectedTab != aTab) {
          //collapse previous active tab group
          if (this.selectedTab.group && this.selectedTab.group != aTab.group) {
            this.selectedTab.group.collapsed = true;
          }
        }

        //Select previous selected tab when current selected tab is clicked
        if (aTab !== this.selectedTab) {
          if (this.selectedTab != null && (this.previousSelectedTab.length == 0 || this.previousSelectedTab[this.previousSelectedTab.length - 1] != this.selectedTab)) {
            this.previousSelectedTab.push(this.selectedTab);
            if (this.previousSelectedTab.length > MAX_STACK_SIZE) {
              this.previousSelectedTab = this.previousSelectedTab.slice(1);
            }
          }
          this.selectedTab = aTab;
        }

        //Hidden tab selected unravel root
        if (aTab.hasAttribute("hidden-child")) {
          this.hiddenSelected(aTab);
        }

        if (aTab.hasAttribute("panel-id") || aTab.globalPinned) {
          let panel;
          if (!aTab.globalPinned) {
            let panelId = aTab.getAttribute("panel-id");
            //Tab Panel is hidden => show
            if (aTab.hasAttribute("tabPanel-hidden")) {
              let changeSelectedTab;
              this.tabPanelShow(panelId, changeSelectedTab = false);
            }
            // Update Panel last-selected tab
            panel = this.tabPanels.find(x => x.id.toString() === panelId);
          } else {
            panel = this.selectedPanel;
          }
          if (panel) {
            if (panel.selectedTab != null && (panel.previousSelectedTab.length == 0 || panel.previousSelectedTab[panel.previousSelectedTab.length - 1] != panel.selectedTab)) {
              panel.previousSelectedTab.push(panel.selectedTab);
              if (panel.previousSelectedTab.length > MAX_STACK_SIZE) {
                panel.previousSelectedTab = panel.previousSelectedTab.slice(1);
              }
            }
            panel.selectedTab = aTab;
          }
        }
      }
    },

    removeTree: function(aTab) {
      let nextTab = getNextTab(aTab);
      let treeDepth = getTreeDepth(aTab);
      if (!isTab(nextTab) || !hasTreeDepth(nextTab) ||
        (getTreeDepth(nextTab) <= treeDepth)) return;
      let tabsToRemove = [];
      tabsToRemove.push(aTab);
      while (nextTab) {
        let nextTabTreeDepth = getTreeDepth(nextTab);
        if (nextTabTreeDepth == null || nextTabTreeDepth <= treeDepth) {
          break;
        }
        tabsToRemove.push(nextTab);
        nextTab = getNextTab(nextTab);
      }
      let animate, suppressWarnAboutClosingWindow;
      window.gBrowser.removeTabs(tabsToRemove, animate = false, suppressWarnAboutClosingWindow = true);
    },

    //Closes the tree under a tab
    // when middle click is pressed
    // on close button
    // or when the tab is a twisted tree
    closeTree: function(aEvent) {
      let button = aEvent.button;
      let aTab = getClosest(aEvent.target, 'tab');
      if (button == 1 || (button == 0 && aTab.hasAttribute("twisted-root"))) {
        this.removeTree(aTab);
        aEvent.preventDefault();
      }
    },

    hiddenSelected: function(aTab) {
      //Find twisted root and unravel it
      let rootId = aTab.getAttribute("hidden-child-rootID");
      let previousTab = this.tabsIds.get(rootId);
      if (previousTab != null) {
        this.toggleTwist(previousTab);
      } else {
        previousTab = getPreviousTab(aTab);
        while (isTab(previousTab)) {
          if (previousTab.hasAttribute("twisted-root") && previousTab.getAttribute("tree-id") === rootId) {
            if (!previousTab.hasAttribute("skipUntwist")) {
              this.toggleTwist(previousTab);
            }
            break;
          }
          previousTab = getPreviousTab(previousTab);
        }
      }
      //Worst case ( tab left hidden and couldn't find hidden root)
      // force unhide
      if (!previousTab || !previousTab.hasAttribute("skipUntwist")) {
        aTab.removeAttribute("hidden-child");
        aTab.removeAttribute("hidden-child-rootID");
        deleteCustomTabValue(aTab, "hidden-child");
        deleteCustomTabValue(aTab, "hidden-child-rootID");
      } else if (previousTab) {
        previousTab.removeAttribute("skipUntwist");
      }
    },

    toggleTwist: function(aTab, forced = false) {
      let nextTab;
      if (aTab.splitview) {
        aTab = aTab.splitview.tabs[0];
        nextTab = getNextTab(aTab.splitview);
      } else nextTab = getNextTab(aTab);

      let treeDepth = getTreeDepth(aTab);
      //Only for tabs with children
      if (!isTab(nextTab) || !hasTreeDepth(nextTab) ||
        (getTreeDepth(nextTab) <= treeDepth))
        return;
      let unhide = false;
      let count = 0;
      let rootId = aTab.getAttribute("tree-id").toString();
      if (aTab.hasAttribute("twisted-root") && !forced) {
        unhide = true;
        if (aTab.getAttribute("mediaPlaying") == "playingChild") {
          aTab.removeAttribute("mediaPlaying");
          if (typeof aTab.mediaChangeHandler == "function") {
            aTab.mediaChangeHandler();
          }
        }
        unsetAsTwistedRoot(aTab);
      } else {
        aTab.setAttribute("twisted-root", true);
        setCustomTabValue(aTab, "twisted-root", 'true');
      }
      while (nextTab) {
        let nextTabTreeDepth = getTreeDepth(nextTab);
        if (nextTabTreeDepth == null || nextTabTreeDepth <= treeDepth) {
          break;
        } else if (unhide) {
          nextTab.removeAttribute("hidden-child");
          nextTab.removeAttribute("hidden-child-rootID");
          deleteCustomTabValue(nextTab, "hidden-child");
          deleteCustomTabValue(nextTab, "hidden-child-rootID");
        } else {
          if (!nextTab.selected || forced) {
            nextTab.setAttribute("hidden-child", true);
            setCustomTabValue(nextTab, "hidden-child", 'true');
          }
          nextTab.setAttribute("hidden-child-rootID", rootId);
          setCustomTabValue(nextTab, "hidden-child-rootID", rootId);
          if (nextTab.mediaChangeController != null && nextTab.mediaChangeController.isPlaying) {
            aTab.setAttribute("mediaPlaying", "playingChild");
          }
        }
        if (!nextTab.hasAttribute("nestTab"))
          count++;
        //Don't unravel nested hidden trees
        if (nextTab.hasAttribute("twisted-root")) {
          let treeDepthNested = getTreeDepth(nextTab);
          nextTab = getNextTab(nextTab);
          if (nextTab.splitview && nextTab.splitview.tabs.length > 1) {
            if (unhide) {
              nextTab.removeAttribute("hidden-child");
              nextTab.removeAttribute("hidden-child-rootID");
              deleteCustomTabValue(nextTab, "hidden-child");
              deleteCustomTabValue(nextTab, "hidden-child-rootID");
            } else {
              if (!nextTab.selected || forced) {
                nextTab.setAttribute("hidden-child", true);
                setCustomTabValue(nextTab, "hidden-child", 'true');
              }
              nextTab.setAttribute("hidden-child-rootID", rootId);
              setCustomTabValue(nextTab, "hidden-child-rootID", rootId);
              if (nextTab.mediaChangeController != null && nextTab.mediaChangeController.isPlaying) {
                aTab.setAttribute("mediaPlaying", "playingChild");
              }
            }
            count++;
            nextTab = getNextTab(nextTab);
          }
          while (nextTab) {
            let nextTabTreeDepthNested = getTreeDepth(nextTab);
            if (nextTabTreeDepthNested == null || nextTabTreeDepthNested <= treeDepthNested) {
              break;
            }
            if (!nextTab.hasAttribute("nestTab"))
              count++;
            if (!unhide && nextTab.mediaChangeController != null && nextTab.mediaChangeController.isPlaying) {
              aTab.setAttribute("mediaPlaying", "playingChild");
            }
            nextTab = getNextTab(nextTab);
          }
        } else nextTab = getNextTab(nextTab);
      }
      addTabChildCount(aTab, count, unhide);
    },

    nestClick: function(aEvent) {
      //Ignore clicks on buttons
      if (getClosest(aEvent.target, '.tab-audio-button, .tab-close-button, .tab-icon-overlay, .tab-note-icon,.tab-media-button, [role="button"]')) {
        return;
      }

      let aTab = getClosest(aEvent.target, 'tab');

      if (aEvent.button == 0) {
        if (aEvent.ctrlKey || aEvent.shiftKey) {
          return;
        }
        // if(!aTab.hasAttribute("untwist")){
        nativeTreeTabs.toggleTwist(aTab);
        // }
      } else if (aEvent.button == 1) {
        nativeTreeTabs.closeTree(aEvent);
        if (aTab) {
          gBrowser.removeTab(aTab);
        }
        // aEvent.preventDefault();
        // aEvent.stopPropagation()
      }
    },

    twistyClick: function(aEvent) {
      if (!SidebarController._sidebarMain.expanded) {
        return;
      }
      let aTab = getClosest(aEvent.target, 'tab');
      if (!aTab.hasAttribute("nestTab") && !aTab.splitview) {
        this.toggleTwist(aTab);
      } else if (aTab.splitview && aTab.splitview.firstChild == aTab) {
        this.toggleTwist(aTab);
      }
    },

    tabClose: function(aTab) {
      let tabId = aTab.getAttribute("tree-id");
      if (this.tabsIds.get(tabId) != null) {
        this.tabsIds.delete(tabId);
      }
      if (aTab.group) {
        this.groupCountUpdate(aTab.group);
      }
      if (aTab.splitview) {
        if (aTab.splitview.tabs.length > 1 && aTab.splitview.tabs[0] == aTab && aTab.hasAttribute("twisted-root")) {
          this.toggleTwist(aTab);
        }
      } else {
        if (!aTab.hasAttribute("skipCloseCheck")) {
          let forceMultiselected;
          this.tabLeaveStrip(aTab, forceMultiselected = true);
        }
      }
      if (aTab.hasAttribute("panel-id")) {
        let panelId = aTab.getAttribute("panel-id");
        window.nativeTreeTabs.panelDecreaseCount(panelId, aTab);
      }
    },

    tabLeaveStrip: function(aTab, forceMultiselected = false) {
      //temp tab leave it be
      if (!aTab.hasAttribute("tree-id")) {
        return;
      }
      let nextTab = getNextTab(aTab);
      let treeDepth = getTreeDepth(aTab);
      // Case when a tab is getting replaced.
      // Browser opens a new tab and closes the old one.
      // Usually happens when a tab opens
      // a link in a different container.
      // (Always open in container option)
      // Don't update children depth then, just replace the opener.

      // Semi-initialize  new tab by transferring values from closing tab
      //  Update values for all children of closing tab too with new tab id
      let nextTabNextTab = (nextTab) ? getNextTab(nextTab) : null;
      if (nextTab && !nextTab.openerTab && nextTabNextTab &&
        aTab.hasAttribute("tree-id") &&
        nextTabNextTab.getAttribute("opener-id") === aTab.getAttribute("tree-id")) {

        let newRoot = nextTab;

        let twistedRootClosed = false;
        if (aTab.hasAttribute("twisted-root")) {
          twistedRootClosed = true;
          newRoot.setAttribute("twisted-root", true);
          setCustomTabValue(newRoot, "twisted-root", 'true');
        }
        newRoot._nttInitialized = true;
        setTreeDepth(newRoot, treeDepth);
        copyOpener(newRoot, aTab);
        setDomainAttr(newRoot);

        let rootId = newRoot.getAttribute("tree-id");

        if (!rootId) {
          //Generate new unique id 
          rootId = (performance.now() + performance.timeOrigin).toFixed(3) * 1000;
          while (rootId === this.lastId)
            rootId = rootId + 1;
          this.lastId = rootId;
          setTabTreeID(newRoot, rootId.toString());
        }
        rootId = rootId.toString();

        // Set Tab Panel if needed
        if (!newRoot.hasAttribute("panel-id") || newRoot.getAttribute("panel-id") != aTab.getAttribute("panel-id")) {
          let panelId = aTab.getAttribute("panel-id");
          let panelExist = this.tabPanels.find(x => x.id.toString() === panelId);
          if (panelExist != null) {
            setPanel(newRoot, panelExist, window);
          } else {
            this.tabPanelOpen([newRoot], null);
          }
        }

        let color = getCustomTabValue(aTab, "customColor");
        if (color) {
          this.setTabCustomColor(newRoot, color, "background");
        }
        let textColor = getCustomTabValue(aTab, "customTextColor");
        if (textColor) {
          this.setTabCustomColor(newRoot, textColor, "text");
        }

        // Update children of closing tab
        nextTab = getNextTab(newRoot);
        while (nextTab) {
          let nextTabTreeDepth = getTreeDepth(nextTab);
          if (nextTabTreeDepth == null || nextTabTreeDepth <= treeDepth) {
            break;
          }
          if (nextTabTreeDepth == treeDepth + 1) {
            setOpener(nextTab, newRoot);
          }
          //if replacing a twisted tab -> twisted
          if (twistedRootClosed) {
            nextTab.setAttribute("hidden-child-rootID", rootId);
            setCustomTabValue(nextTab, "hidden-child-rootID", rootId);
          }
          nextTab = getNextTab(nextTab);
        }
        return;
      } else {
        if (aTab._nttInitialized && nextTab && !nextTab._nttInitialized && (nextTabNextTab == null || nextTabNextTab._nttInitialized)) {
          // this is used to avoid closing Tab Panels
          // when only one initialized tab exists and it closes
          // (tab replaced case)
          this.initTab(nextTab);
        }
        if (aTab.hasAttribute("twisted-root")) {
          // unravel if twisted
          this.toggleTwist(aTab);
        }
      }

      // Update children depth level
      while (nextTab) {
        let nextTabTreeDepth = getTreeDepth(nextTab);
        if (nextTabTreeDepth == null || nextTabTreeDepth <= treeDepth) {
          break;
        }
        let newDepth = nextTabTreeDepth - 1;
        if ((!multiSelected(nextTab) || forceMultiselected) && getCustomTabValue(nextTab, "draggedFromWindow") == "") {
          setTreeDepth(nextTab, newDepth);
        }
        nextTab = getNextTab(nextTab);
      }
    },

    rerootPossibleChildren: function(aTab, restoredDepth) {
      //If children are opened/restored before their root tab
      // update their depth level to match the root (reroot them)
      let nextTab = getNextTab(aTab);
      let restoredTreeId = getCustomTabValue(aTab, "tree-id");
      if (restoredTreeId) {
        aTab.setAttribute("tree-id", restoredTreeId);
        window.nativeTreeTabs.tabsIds.set(restoredTreeId, aTab);
        let childrenId = [];
        childrenId.push(restoredTreeId);
        let rootTreeDepth = parseInt(restoredDepth, 10);
        //Find direct children (Depth difference == 1 )
        while (nextTab && nextTab.hasAttribute("opener-id") && nextTab.getAttribute("opener-id") === restoredTreeId) {
          let depthPreRestore = getTreeDepth(nextTab);
          setOpener(nextTab, aTab);
          setTreeDepth(nextTab, rootTreeDepth + 1);
          nextTab = getNextTab(nextTab);
          //Fix grandchildren
          while (nextTab) {
            let nextTabTreeDepth = getTreeDepth(nextTab);
            if (nextTabTreeDepth == null || nextTabTreeDepth <= depthPreRestore) {
              break;
            }
            let newDepth = nextTabTreeDepth - depthPreRestore + rootTreeDepth + 1;
            setTreeDepth(nextTab, newDepth);
            nextTab = getNextTab(nextTab);
          }
        }
      }
    },

    tabRestore: function(aTab) {

      let restoredDepth = getCustomTabValue(aTab, "tree-depth");
      let restoredOpenerId = getCustomTabValue(aTab, "opener-id");

      if (restoredOpenerId) {
        aTab.setAttribute("opener-id", restoredOpenerId);
      }
      if (restoredDepth && restoredDepth != '0' && restoredOpenerId) {
        let possibleParent = this.tabsIds.get(restoredOpenerId);
        if (possibleParent != null) {
          //found parent
          setTreeDepth(aTab, getTreeDepth(possibleParent) + 1);
          if (getRootTab(aTab) == possibleParent) {
            //if parent had moved, don't restore depth
            restoredDepth = getTreeDepth(possibleParent) + 1;
          }
        }
        //Didn't found parent and need fix
        else if (getPreviousTab(aTab)) {
          let prvDepth = getTreeDepth(getPreviousTab(aTab));
          if (prvDepth && restoredDepth > prvDepth + 1) {
            restoredDepth = prvDepth + 1;
          }
        }
      }
      if (restoredDepth) {
        setTreeDepth(aTab, restoredDepth);
        //Fix children depth when a root is restored
        this.rerootPossibleChildren(aTab, restoredDepth);
      }
      let nestTab = getCustomTabValue(aTab, "nestTab");
      if (nestTab) {
        aTab.setAttribute("nestTab", "");
        aTab.label = nestTab;
        let icon = getCustomTabValue(aTab, "customIcon");
        if (icon) {
          this.setTabCustomIcon(aTab, icon);
        }
      }
      let color = getCustomTabValue(aTab, "customColor");
      if (color) {
        this.setTabCustomColor(aTab, color, "background");
      }
      let textColor = getCustomTabValue(aTab, "customTextColor");
      if (textColor) {
        this.setTabCustomColor(aTab, textColor, "text");
      }

      let twistedRoot = getCustomTabValue(aTab, "twisted-root");
      if (twistedRoot) {
        aTab.setAttribute("twisted-root", true);
        restoreCount(aTab);
      }

      let hiddenChild = getCustomTabValue(aTab, "hidden-child");
      let hiddenChildRoot = getCustomTabValue(aTab, "hidden-child-rootID");
      if (hiddenChild && hiddenChildRoot) {
        aTab.setAttribute("hidden-child", true);
        aTab.setAttribute("hidden-child-rootID", hiddenChildRoot);
        if (aTab.selected) {
          this.hiddenSelected(aTab);
        }
      }
    },

    tabOpen: function(aTab) {
      this.initTreeDepth(aTab);
      this.observeTab(aTab, ["pending", "bursting", "open"], this.initTab);
    },

    attachTabListeners: function(aTab) {
      aTab.addEventListener("dragend", this, true);
      aTab.addEventListener("dragstart", this, true);
      let iconStack = aTab.querySelector(".tab-icon-stack");
      if (iconStack != null) {
        iconStack.addEventListener("click", this);
      }
      let closeButton = aTab.querySelector(".tab-close-button");
      if (closeButton != null) {
        closeButton.addEventListener("click", this, true);
      }
    },

    removeTabListeners: function(aTab) {
      aTab.removeEventListener("dragend", this, true);
      aTab.removeEventListener("dragstart", this, true);
      let iconStack = aTab.querySelector(".tab-icon-stack");
      if (iconStack != null) {
        iconStack.removeEventListener("click", this);
      }
      let closeButton = aTab.querySelector(".tab-close-button");
      if (closeButton != null) {
        closeButton.removeEventListener("click", this, true);
      }
      if (aTab.hasAttribute("nestTab"))
        aTab.removeEventListener("click", this.nestClick);
    },

    initTab: function(aTab) {
      if (aTab._nttInitialized || aTab.closing) {
        //already initialized
        return;
      }

      let dragged = getCustomTabValue(aTab, "draggedFromWindow");
      let openerFound = false;

      if ((aTab.hasAttribute("tree-id") && dragged == "")) {
        //already initialized
        // return;
      } else {
        //Solo tab in window
        let soloTab = (window.gBrowser.tabs.length == 1) ? true : false;
        let restoredId = getCustomTabValue(aTab, "tree-id");

        if (!restoredId) {
          //Generate new unique id 
          let timeNow = (performance.now() + performance.timeOrigin).toFixed(3) * 1000;
          while (timeNow === this.lastId) timeNow = timeNow + 1;
          this.lastId = timeNow;
          setTabTreeID(aTab, timeNow.toString());
        } else {
          aTab.setAttribute("tree-id", restoredId);
          window.nativeTreeTabs.tabsIds.set(restoredId, aTab);
        }

        let treeDepth = getCustomTabValue(aTab, "tree-depth");
        if (treeDepth && !soloTab) {
          treeDepth = setTreeDepth(aTab, treeDepth);
        } else {
          treeDepth = aTab.getAttribute("tree-depth");
          //Tab didn't depth initialized for some reason
          if (treeDepth == null) {
            treeDepth = this.initTreeDepth(aTab);
          }
          setCustomTabValue(aTab, "tree-depth", treeDepth.toString());
        }

        let openerId = getCustomTabValue(aTab, "opener-id");
        if (openerId) {
          aTab.setAttribute("opener-id", openerId);
          //Check if tab parent was restored
          // before tab opened => restore depth
          treeDepth = getTreeDepth(aTab);
          let possibleParent = getPreviousTab(aTab);
          let checked = 0;
          while (isTab(possibleParent)) {
            let possibleParentDepth = getTreeDepth(possibleParent);
            if (checked > 0) {
              if (possibleParentDepth && possibleParentDepth == 0) {
                break;
              }
            } else {
              if (possibleParentDepth == null) {
                break;
              }
            }
            checked++;
            if (possibleParent.getAttribute("tree-id") == openerId) {
              setTreeDepth(aTab, possibleParentDepth + 1);
              setOpener(aTab, possibleParent);
              openerFound = true;
              break;
            }
            possibleParent = getPreviousTab(possibleParent);
          }
        } else {
          if (aTab.openerTab != null && parseInt(treeDepth, 10) != 0) {
            setOpener(aTab, aTab.openerTab);
          }
        }
        //if children were opened before their root => reRootThem 
        this.rerootPossibleChildren(aTab, getTreeDepth(aTab));

        let twistedRoot = getCustomTabValue(aTab, "twisted-root");

        if (twistedRoot) {
          aTab.setAttribute("twisted-root", true);
          restoreCount(aTab);
        }
        let hiddenChild = getCustomTabValue(aTab, "hidden-child");
        let hiddenChildRoot = getCustomTabValue(aTab, "hidden-child-rootID");
        if (hiddenChild && hiddenChildRoot) {
          aTab.setAttribute("hidden-child", true);
          aTab.setAttribute("hidden-child-rootID", hiddenChildRoot);
          increaseChildCount(aTab);
        }
      }

      let domain = setDomainAttr(aTab);

      if (this.autoColorTabs.value) {
        setTimeout(() => {
          try {
            if (aTab.pinned && domain == "about:blank") {
              const savedDomain = getCustomTabValue(aTab, "lastDomain");
              if (savedDomain != null && savedDomain != "") {
                aTab._currentDomain = savedDomain;
                aTab.setAttribute("domain", aTab._currentDomain);
                domain = savedDomain;
              }
            }
            this.autoColorizeTabByDomain(aTab, domain);
          } catch {}
        }, 0);
      }

      let nestTab = getCustomTabValue(aTab, "nestTab");
      if (nestTab && !aTab.hasAttribute("nestTab")) {
        aTab.setAttribute("nestTab", "");
        aTab.label = nestTab;
        aTab.setAttribute("label", nestTab);
        aTab.addEventListener("click", this.nestClick);
        let nestLabel = aTab.querySelector("[nestLabel]");
        if (nestLabel == null) {
          nestLabel = document.createElement("label");
          nestLabel.setAttribute("class", "tab-label tab-text");
          nestLabel.setAttribute("nestLabel", "");
          nestLabel.setAttribute("fadein", "");
        }
        nestLabel.textContent = nestTab;
        let tabLabel = aTab.querySelector(".tab-label");
        tabLabel.after(nestLabel);
        let icon = getCustomTabValue(aTab, "customIcon");
        if (icon) {
          this.setTabCustomIcon(aTab, icon);
        }
        if (aTab.selected) {
          //make  nest tab is not selected
          this.tabSelected(aTab);
        }
      }
      let color = getCustomTabValue(aTab, "customColor");
      if (color) {
        this.setTabCustomColor(aTab, color, "background");
      }
      let textColor = getCustomTabValue(aTab, "customTextColor");
      if (textColor) {
        this.setTabCustomColor(aTab, textColor, "text");
      }

      if (aTab.group) {
        this.groupCountUpdate(aTab.group);
      }

      let previousTab = getPreviousTab(aTab);
      //out of window dragging, remove old values
      if (dragged) {
        deleteCustomTabValue(aTab, "draggedFromWindow");
        let thisWindowId = window.docShell.outerWindowID.toString();
        if (dragged != thisWindowId) {
          deleteCustomTabValue(aTab, "panel-id");
          deleteCustomTabValue(aTab, "panel-icon");
          deleteCustomTabValue(aTab, "panel-label");
          // if opener was not dragged together to new window
          if (!openerFound)
            deleteCustomTabValue(aTab, "opener-id");
        }
      }

      let globalPinned = getCustomTabValue(aTab, "global-pinned");

      if (!globalPinned) {
        if (!aTab.hasAttribute("panel-id")) {
          let restorePaneldId = getCustomTabValue(aTab, "panel-id");
          let foundPanel = false;
          if (restorePaneldId != null && restorePaneldId != "") {
            let panelId = restorePaneldId.toString();
            let panel = this.tabPanels.find(x => x.id.toString() === panelId);
            if (!panel) {
              //Panel no longer exists => restore it
              let relabel = "restored " + panelId;
              let restorePanelLabel = getCustomTabValue(aTab, "panel-label");
              if (!restorePanelLabel) {
                restorePanelLabel = "Restored Panel";
              }

              let forceShow;
              // open Panel in bottom
              panel = this.tabPanelOpen(null, restorePanelLabel, panelId, forceShow = false, -1);

              let restorePanelIcon = getCustomTabValue(aTab, "panel-icon");
              if (restorePanelIcon != "") {
                this.setPanelIcon(panel, restorePanelIcon);
              }
            } else {
              //Panel exists
              if (!findPanelInMenu(panel)) {
                //usually for the first Tab Panel
                let checkIt;
                addNewPanelInMenu(panel, checkIt = false);
              }
            }
            setPanel(aTab, panel, window);
            foundPanel = true;

            if (aTab.selected) {
              if (this.selectedPanel != panel) {
                let changeSelectedTab;
                this.tabPanelShow(panel, changeSelectedTab = false);
              }
            }

            if (this.selectedPanel === panel) {
              unHideTab(aTab);
            } else {
              hideTab(aTab);
            }

          } else {
            let prvPanel = aTab.getAttribute("panel-id");
            if (prvPanel != null) {
              let panelExist = this.tabPanels.find(x => x.id.toString() === prvPanel);
              if (panelExist != null) {
                foundPanel = true;
                if (!findPanelInMenu(panelExist)) {
                  let checkIt;
                  addNewPanelInMenu(panelExist, checkIt = false);
                }
                setPanel(aTab, panelExist, window);
                if (this.selectedPanel === panelExist) {
                  unHideTab(aTab);
                } else if (!aTab.selected) {
                  hideTab(aTab);
                }
              }
            }
          }

          if (foundPanel === false) {
            //Check if selected Panel actually exists
            this.makeSureSelectedPanelExists();
            if (this.tabPanels.length == 0 || this.selectedPanel == null) {
              // No Tab Panel is open => Open default one
              let label;
              if (this.tabPanels.length == 0) {
                label = this.defaultPanelName.value;
                if (label == null) {
                  label = "Default Panel";
                }
              }
              let defPanel = this.tabPanelOpen(null, label, getNextAvailableId(this.tabPanels));
              setPanel(aTab, this.selectedPanel, window);
              this.tabPanelShow(this.selectedPanel);
            } else {
              setPanel(aTab, this.selectedPanel, window);
              unHideTab(aTab);
            }
          }
        }

        let aTabPanelId = aTab.getAttribute("panel-id");
        let movedBefore = false;
        let movedAfter = false;
        let checkPosition = false;
        // Check if other tabs in the same Tab Panel exists
        // if the tab is not sticked to them
        // move it there, (pinned status is taken in account)
        // might have changed
        previousTab = getPreviousTab(aTab);
        if (previousTab) {
          if (previousTab._nttInitialized == null) {
            // if(previousTab.closing){
            //   previousTab = getPreviousTab(previousTab);
            // }
            // previous tab not yet initialized?
            // (probably on closed tabs reopen)
            // make sure it is
            this.initTab(previousTab);
          }
          if (previousTab.hasAttribute("panel-id") && previousTab.getAttribute("panel-id") != aTabPanelId) {
            let groupFixed = false;
            if (!aTab.pinned && aTab.group) {
              // Force tabs inside Tab Groups to have the same Tab Panel 
              // as the first tab of the Group
              let groupPanelID = aTab.group.tabs[0].getAttribute("panel-id");
              if (groupPanelID && groupPanelID != aTabPanelId) {
                let groupPanel = this.tabPanels.find(x => x.id.toString() === groupPanelID);
                if (groupPanel) {
                  groupFixed = true;
                  setPanel(aTab, groupPanel, window);
                } else {
                  throw new Error("Group Tab Panel not found")
                }
              }
            }
            if (!groupFixed) {
              checkPosition = true;
              // Opened after another Panels tabs while tabs of the same Panels exist before them?
              // move backwards
              movedBefore = correctTabLocationAccordingToPanelId(aTab, aTabPanelId, -1);
            }
          }
        }
        let nextTab = getNextTab(aTab);

        if (nextTab && ((nextTab.hasAttribute("panel-id") && nextTab.getAttribute("panel-id") != aTabPanelId) || nextTab.globalPinned)) {
          checkPosition = true;
          // Opened at (top) and there are another Panel tabs between the opened tab and its Panel tabs 
          // edge case (unless open new tab at top from script settings is enabled, this shouldn't happen)
          movedAfter = correctTabLocationAccordingToPanelId(aTab, aTabPanelId, 1);
        }

        if (previousTab == null) {
          // First non pinned tab.
          // Check because it might not have
          // any pinned tab on its Panel
          // and because pinned tabs  are restore first,
          // they will override its Panel order (should be first)
          checkPosition = true;
        }
        if (!aTab.pinned && checkPosition) {
          // Will check non pinned tabs that have no other tabs of the same Tab Panel existing (or initialized yet)
          // if they are in the right position according to their Panel Index
          let aTabTabPanelIndex = nativeTreeTabs.tabPanels.findIndex(x => x.id.toString() === aTabPanelId);
          if (aTabTabPanelIndex == null || aTabTabPanelIndex < 0) {
            console.error("index", aTabTabPanelIndex, "id", aTabPanelId, "Tab without Panel was called to fix")
          }
          fixTabOrPanelPosition(aTab, aTabPanelId);
        }
      } else {
        if (!aTab.pinned) {
          gBrowser.pinTab(aTab);
        }
        globalPinTab(aTab);
      }

      aTab._nttInitialized = true;
    },

    initTreeDepth: function(aTab) {

      this.attachTabListeners(aTab);

      let rootTab = aTab.openerTab;

      // Find possible opener, if domain matches current tab
      let uriString = aTab._fullLabel || gBrowser.getTabTooltip(aTab);
      if (rootTab == null && uriString) {
        let currentTab = window.gBrowser.selectedTab;
        let currentUrl = currentTab.linkedBrowser.currentURI.spec;
        if (compareDomains(currentUrl, uriString)) {
          aTab.openerTab = currentTab;
          rootTab = currentTab;
        }
      }

      let treeDepth = 0;
      if (rootTab != null && !rootTab.pinned) {
        let parentDepth = getTreeDepth(rootTab);
        if (parentDepth != null) {
          treeDepth = parentDepth + 1;
          let newPosition = getPositionUnderRoot(rootTab);
          skipNextMoveCheck(aTab);
          //Move new tabs directly under parent
          if (this.moveNewTabsDirectlyUnderParent.value) {
            gBrowser.moveTabAfter(aTab, rootTab);
          } else {
            gBrowser.moveTabAfter(aTab, getLastInTree(rootTab));
          }
          removeSkipNextMoveCheck(aTab);
        }
      }
      //Case when a zero depth tab spawns inside a tree
      else if (rootTab == null && getPreviousTab(aTab) != null && getNextTab(aTab) != null) {
        let previousTab = getPreviousTab(aTab);
        let nextDepth = getTreeDepth(getNextTab(aTab));
        let prvDepth = getTreeDepth(previousTab);
        if (prvDepth != null && treeDepth <= prvDepth && nextDepth != null && (prvDepth <= nextDepth && nextDepth != 0)) {
          treeDepth = nextDepth;
        }
      }
      treeDepth = setTreeDepth(aTab, treeDepth);
      if (rootTab != null && rootTab.hasAttribute("twisted-root")) {
        this.toggleTwist(rootTab);
      }
      let dragged = getCustomTabValue(aTab, "draggedFromWindow");
      setTimeout(() => {
        if (!aTab.hasAttribute("tree-id") || dragged != "") {
          this.initTab(aTab);
        }
      }, 100);
      return treeDepth;
    },

    observe: function(subject, topic, name) {
      if (topic == "nsPref:changed") {
        if (name == nativeTreeTabs._updatingPref) {
          //self updated => ignore
          return;
        }
        if (name == "treeTabs.enabled") {
          let enabled = getPref("treeTabs.enabled");
          if (enabled == true && nativeTreeTabs._initialized === false) {
            nativeTreeTabs.init();
          } else if (enabled == false && nativeTreeTabs._initialized === true) {
            nativeTreeTabs.uninit();
          }
          return;
        }
        let included = nativeTreeTabs.observedPrefs.get(name);
        if (included != null) {
          let value = getPref(name);
          if (value != null) {
            if (included.hasOwnProperty('keys')) {
              //keyboard shortcut
              if (value == "reset") {
                //reset button
                //restore default value
                setPref(name, included.value);
                nativeTreeTabs.updateShortCut(included, included.value);
              } else
                //New keys set
                nativeTreeTabs.updateShortCut(included, value);
            } else {
              included.value = value;
            }
            if (included.hasOwnProperty('onEnable') && value == true) {
              included.onEnable.call(this, true);
            }
            if (included.hasOwnProperty('onDisable') && value == false) {
              included.onDisable.call(this, false);
            }
          } else {
            if (!included.hasOwnProperty('keys')) {
              //Deleted => restore last saved
              setPref(name, included.value)
            }
          }
          return;
        }

        if (name === "treeTabs.style.domainColorRules") {
          updateDomainColorRulesStyle();
          return;
        }


        let styleSvc = Cc["@mozilla.org/content/style-sheet-service;1"].getService(
          Ci.nsIStyleSheetService
        );
        nativeTreeTabs.customStyle.forEach(function(style) {
          styleSvc.unregisterSheet(style[0], style[1]);
        });
        nativeTreeTabs.customStyle = [];
        nativeTreeTabs.customStyle.push(loadTabPanelsstyle());
        nativeTreeTabs.customStyle.push(loadNTTstyle());

      }
    },

    observeTab: function(target, attributeList, action) {
      let tabObserver = new MutationObserver(function(mutations, observer) {
        mutations.forEach(function(mutation) {
          if (mutation.type === "attributes") {
            let man = mutation.attributeName;
            if (attributeList.includes(man)) {
              observer.disconnect();
              action.call(nativeTreeTabs, mutation.target);
            }
          }
        });
      });
      tabObserver.observe(target, {
        subtree: false,
        childList: false,
        attributes: true,
      });
      this.observersList.push(tabObserver);
    },

    updateShortCut: function(customVar, keyVal) {
      customVar.keys = parseShortcut(keyVal);
      let found = this.shortcuts.find(s => s.id == customVar.id);
      if (found == null) {
        //first time updated => save it
        this.shortcuts.push(customVar);
      }
      let foundInMap = null;
      for (let [key, value] of nativeTreeTabs.shortcutsMap.entries()) {
        if (value === customVar.id)
          foundInMap = key;
      }
      if (foundInMap != null) {
        nativeTreeTabs.shortcutsMap.delete(foundInMap);
      }
      if (keyVal != "") {
        const key = (customVar.keys.ctrl ? 1 : 0) |
          (customVar.keys.alt ? 2 : 0) |
          (customVar.keys.shift ? 4 : 0) |
          (customVar.keys.meta ? 8 : 0) |
          (customVar.keys.key << 4);
        nativeTreeTabs.shortcutsMap.set(key, customVar.id);
      }
    },

    observeTopic: function(topic, customVar = null, setValue = null, valueCheck = null, valueCheckArgs = null, runOnEnableOnInit = true) {
      let topicValue = getPref(topic);
      if (customVar != null) {
        if (topicValue != null) {
          if (valueCheck != null)
            topicValue = valueCheck(topic, topicValue, valueCheckArgs);
          customVar.value = topicValue;
          if (customVar.hasOwnProperty('keys')) {
            customVar.value = setValue;
            this.updateShortCut(customVar, topicValue);
          } else {
            customVar.value = topicValue;
          }
        } else if (setValue != null) {
          setPref(topic, setValue);
          customVar.value = setValue;
          if (customVar.hasOwnProperty('keys')) {
            this.updateShortCut(customVar, setValue);
          }
        }
        if (customVar.hasOwnProperty('onEnable') && topicValue != false && runOnEnableOnInit &&
          (topicValue == true || setValue == true)) {
          setTimeout(() => {
            customVar.onEnable.call(this, true);
          }, 100);
        }
      } else if (setValue != null) {
        if (topicValue == null)
          setPref(topic, setValue);
        else if (valueCheck != null)
          valueCheck(topic, topicValue, valueCheckArgs);
      }
      this.observedPrefs.set(topic, customVar);
      Services.prefs.addObserver(topic, this);
    },

    checkOrSetPref: function(name, value) {
      let pref = getPref(name);
      if (pref != null) {
        return pref;
      }
      this._updatingPref = name;
      setPref(name, value);
      this._updatingPref = null;
      return value;
    },

    initPreferences: function() {

      let isIntegerValueCheck = function(prefName, val, {
        minValue = null,
        maxValue = null,
        defaultValue
      }) {
        if (!Number.isInteger(val) || (maxValue != null && val > maxValue) || (minValue != null && val < minValue)) {
          console.warn(`Pref was reset ${prefName} (failed value:${val})`);
          setPref(prefName, defaultValue);
          return defaultValue;
        }
        return val;
      }

      let isBoolean = function(prefName, val, {
        defaultValue
      }) {
        if (typeof val != 'boolean') {
          console.warn(`Pref was reset ${prefName} (failed value:${val})`);
          setPref(prefName, defaultValue);
          return defaultValue;
        }
        return val;
      }

      let isString = function(prefName, val, {
        defaultValue
      }) {
        if (typeof val != 'string') {
          console.warn(`Pref was reset ${prefName} (failed value:${val})`);
          setPref(prefName, defaultValue);
          return defaultValue;
        }
        return val;
      }

      let switchOnCloseValueCheck = function(prefName, val) {
        let newValue = val;
        let failed = false;
        val = val.split(",");
        for (let i = 0; i <= 10; i++) {
          if (!val.includes(i.toString())) {
            failed = true;
            newValue = newValue + "," + i.toString();
          }
        }
        if (failed) {
          console.warn(`Pref was reset ${prefName} (failed value:${val})`);
          setPref(prefName, newValue);
        }
        return newValue;
      }

      let colorAutoPerDomainParametersValueCheck = function(prefName, val, defaultValue) {
        try {
          const params = JSON.parse(val);
          if ((typeof params.step == null || !Number.isInteger(params.step) || params.step < 1 || params.step > 359) ||
            (typeof params.lightModeBrightness == null || !Number.isInteger(params.lightModeBrightness) || params.lightModeBrightness < 1 || params.lightModeBrightness > 100) ||
            (typeof params.darkModeBrightness == null || !Number.isInteger(params.darkModeBrightness) || params.darkModeBrightness < 1 || params.darkModeBrightness > 100) ||
            (params.lightModeBrightness < params.darkModeBrightness) ||
            (typeof params.lightSalt == null || !Number.isInteger(params.lightSalt) || params.lightSalt < 0 || params.lightSalt > 100) ||
            (typeof params.saturationLow == null || !Number.isInteger(params.saturationLow) || params.saturationLow < 0 || params.saturationLow > 100) ||
            (typeof params.saturationLowMax == null || !Number.isInteger(params.saturationLowMax) || params.saturationLowMax < params.saturationLow || params.saturationLowMax > 100) ||
            (typeof params.saturationHighStart == null || !Number.isInteger(params.saturationHighStart) || params.saturationHighStart < params.saturationLowMax || params.saturationHighStart > 100) ||
            (typeof params.saturationHighMax == null || !Number.isInteger(params.saturationHighMax) || params.saturationHighMax < params.saturationHighStart || params.saturationHighMax > 100) ||
            (typeof params.allowedSimilarityWithCustomSetColors == null || !(typeof params.allowedSimilarityWithCustomSetColors == "number")) ||
            (typeof params.minimumDistinctColors == null || !Number.isInteger(params.minimumDistinctColors)) ||
            (typeof params.minimumDistinctColorsTriesPerStep == null || !Number.isInteger(params.minimumDistinctColorsTriesPerStep) || params.minimumDistinctColorsTriesPerStep > 100)
          ) {
            throw new Error(prefName + " was wrong and was reset");
          }
        } catch (error) {
          console.error(error);
          setPref(prefName, defaultValue);
          return defaultValue;
        }
        return val;
      }

      this.observeTopic("treeTabs.behavior.lockCtrlTabInPanel", this.lockCtrlTabInPanel, this.lockCtrlTabInPanel.value);
      this.observeTopic("treeTabs.behavior.noSwitchOnTabDrag", this.noSwitchOnTabDrag, this.noSwitchOnTabDrag.value);
      this.observeTopic("treeTabs.behavior.switchSelectedOnClick", this.switchSelectedOnClick, this.switchSelectedOnClick.value);
      this.observeTopic("treeTabs.behavior.switchSelectedOnClickStayOnPanel", this.switchSelectedOnClickStayOnPanel, this.switchSelectedOnClickStayOnPanel.value);
      this.observeTopic("treeTabs.behavior.hopOverUnloadedTabs", this.hopOverUnloadedTabs, this.hopOverUnloadedTabs.value);
      this.observeTopic("treeTabs.behavior.hopOverCollapsedTabs", this.hopOverCollapsedTabs, this.hopOverCollapsedTabs.value);
      this.observeTopic("treeTabs.behavior.hopOverCollapsedTabsInlcudeRestored", this.hopOverCollapsedTabsIncludeRestoredTabs, this.hopOverCollapsedTabsIncludeRestoredTabs.value);
      this.observeTopic("treeTabs.behavior.collapseTreesAutomatically", this.collapseTreesAutomatically, this.collapseTreesAutomatically.value);
      this.observeTopic("treeTabs.behavior.collapseGroupsAutomatically", this.collapseGroupsAutomatically, this.collapseGroupsAutomatically.value);
      this.observeTopic("treeTabs.behavior.smartResizeSidebar", this.autohideSidebar, this.autohideSidebar.value);
      this.observeTopic("treeTabs.behavior.smartResizeSidebarNormalModeAutoExpand", this.autohideSidebarNormalModeAutoExpand, this.autohideSidebarNormalModeAutoExpand.value);
      this.observeTopic("treeTabs.behavior.changePanelOnScroll", this.changePanelOnScroll, this.changePanelOnScroll.value);
      this.observeTopic("treeTabs.behavior.openNewTabsLocation", this.openNewTabsLocation, this.openNewTabsLocation.value, isIntegerValueCheck, {
        minValue: 0,
        maxValue: 2,
        defaultValue: 0
      });
      this.observeTopic("treeTabs.behavior.goBackBehavior", this.goBackBehavior, this.goBackBehavior.value, isIntegerValueCheck, {
        minValue: 0,
        maxValue: 2,
        defaultValue: 0
      });
      this.observeTopic("treeTabs.behavior.globalTabsClose", this.globalTabsClose, this.globalTabsClose.value, isIntegerValueCheck, {
        minValue: 0,
        maxValue: 3,
        defaultValue: 0
      });
      this.observeTopic("treeTabs.behavior.switchOnClose", this.switchOnClose, this.switchOnClose.value, switchOnCloseValueCheck);
      this.observeTopic("treeTabs.rootTabTopMargin");
      this.observeTopic("treeTabs.branchTabTopMargin");
      this.observeTopic("treeTabs.tabHeight");
      this.observeTopic("treeTabs.labelFontSize");
      this.observeTopic("treeTabs.tabBorderRadius");
      this.observeTopic("treeTabs.style.tabLeftRightPadding");
      this.observeTopic("treeTabs.style.tabIconStart");
      this.observeTopic("treeTabs.style.pinnedTabWidth");
      this.observeTopic("treeTabs.style.childCounterSize");
      this.observeTopic("treeTabs.style.treeIndentation");
      this.observeTopic("treeTabs.style.collapsedChildrenCounter", null, true, isBoolean, true);
      this.observeTopic("treeTabs.style.customText", null, true, isBoolean, true);
      this.observeTopic("treeTabs.style.customBackground", null, true, isBoolean, true);
      this.observeTopic("treeTabs.style.customSelectedTabStyle", null, true, isBoolean, true);
      this.observeTopic("treeTabs.style.panelHeaderTabCounter", null, true, isBoolean, true);
      this.observeTopic("treeTabs.style.groupTabCounter", null, true, isBoolean, true);
      this.observeTopic("treeTabs.style.bookmarksToolbarReposition", null, true, isBoolean, true);
      this.observeTopic("treeTabs.style.colorPerUsercontextId", null, true, isBoolean, true);
      let runOnEnableOnInit;
      this.observeTopic("treeTabs.style.colorAutoPerDomain", this.autoColorTabs, this.autoColorTabs.value, isBoolean, false, runOnEnableOnInit = false);
      this.observeTopic("treeTabs.style.domainColorRules");
      this.observeTopic("treeTabs.style.customColorIntensity");
      this.observeTopic("treeTabs.style.fadeSessionRestoredTabs", null, true, isBoolean, true);


      let colorGenParams = JSON.stringify({
        // how many hue degrees between generated
        // colors until 360
        // 20 means 360/20 = 18 different hues
        // to generate colors from
        // * 2 (one low saturated, 
        // and one one high) = 36 colors 
        step: 20,
        // light theme colors brightness
        // values in [0,100]
        lightModeBrightness: 80,
        // dark theme (also [0,100] < light theme value)
        darkModeBrightness: 40,
        // change it from 0 to add randomness in light
        // must add up to 100 + lightModeBrightness
        lightSalt: 0,
        // the low saturated colors
        // saturation value
        // random in range 
        // [saturationLow,saturationLowMax]
        saturationLow: 68,
        saturationLowMax: 68,
        // range for high
        // saturated colors
        saturationHighStart: 96,
        saturationHighMax: 98,
        // will not add colors  too similar
        // to custom set ones
        // 100 is 100% same colors (brightness and hue)
        allowedSimilarityWithCustomSetColors: 94.0,
        // min colors to generate
        // (will override step if not reached)
        minimumDistinctColors: 9,
        // tries to generate colors in each step
        // if minimum is not reached.
        // useful in high randomness
        // useless when no randomness exists
        minimumDistinctColorsTriesPerStep: 3
      });

      this.observeTopic("treeTabs.style.colorAutoPerDomainParameters", this.colorGenParameters, colorGenParams, colorAutoPerDomainParametersValueCheck, colorGenParams);
      this.observeTopic("treeTabs.style.colorAutoPerDomainSeed", this.colorGenSeed, this.colorGenSeed.value, isIntegerValueCheck, {
        minValue: 0,
        maxValue: 0x7FFFFFFF,
        defaultValue: 0
      });

      // Trick to update styles when window uidensity changes
      // (used for Personal toolbar repositioning)
      // also possible with observing "browser.uidensity" 
      // but it would lead to wrong computed style calculations,
      // cause the CSS styling won't have finished applying  
      this.observedPrefs.set("uidensitychanged", null);
      window.addEventListener("uidensitychanged", () => {
        // Attribute + styles have been applied at this point,
        // but layout may still be pending
        // requestAnimationFrame(() => {
        //   requestAnimationFrame(() => {
        nativeTreeTabs.observe(null, "nsPref:changed", "uidensitychanged");
        //   });
        // });
      });
      // this.observeTopic("browser.uidensity");
      this.observeTopic("treeTabs.style.addColorTabContext", this.addColorTabContext, this.addColorTabContext.value, isBoolean, true);
      this.observeTopic("treeTabs.style.customGroups", null, 1, isIntegerValueCheck, {
        minValue: 0,
        maxValue: 5,
        defaultValue: 1
      });
      this.observeTopic("treeTabs.style.twistyStyle", null, 0, isIntegerValueCheck, {
        minValue: 0,
        maxValue: 3,
        defaultValue: 0
      });
      this.observeTopic("treeTabs.style.contextLineStyle", null, 1, isIntegerValueCheck, {
        minValue: 0,
        maxValue: 8,
        defaultValue: 1
      });
      this.observeTopic("treeTabs.defaultPanelName", this.defaultPanelName, this.defaultPanelName.value, isString, "Default Panel");
      this.observeTopic("browser.tabs.insertRelatedAfterCurrent", this.moveNewTabsDirectlyUnderParent);
      this.observeTopic("treeTabs.update.autoUpdate", this.autoUpdate, this.autoUpdate.value, isBoolean, true);
      setPref("browser.tabs.dragDrop.createGroup.enabled", false);
      setPref("browser.tabs.groups.smart.enabled", false);
      setPref("svg.context-properties.content.enabled", true);

      const currentBrowserVersion = (AppConstants.MOZ_APP_NAME == "firefox") ? AppConstants.MOZ_APP_VERSION : Services.appinfo.version;
      if (!isNewVersion(currentBrowserVersion, "154")) {
        // Version < 154
        setPref("treeTabs.browserVersion153", true);
      } else {
        clearUserPref("treeTabs.browserVersion153");
      }

    },

    defaultFunctionWrap: function() {

      this.originalAddTab = gBrowser.addTab;
      gBrowser.addTab = function(uri, params = {}, ...rest) {
        try {
          if (nativeTreeTabs.openNewTabsLocation.value != 0 &&
            ((params == null || typeof params !== "object") || (
              !params.relatedToCurrent &&
              params.openerTab == null &&
              params.insertTab == null &&
              params.tabIndex == null))) {
            //open new + no related + without opener tabs on top, if the pref is set
            let panelTopTab;
            if (nativeTreeTabs.openNewTabsLocation.value == 1)
              panelTopTab = gBrowser.tabs.find(t => !t.pinned && !t.hasAttribute("tabPanel-hidden"));
            else {
              //under top most groups pref is set
              panelTopTab = gBrowser.tabs.find(t => !t.pinned && !t.hasAttribute("tabPanel-hidden") && !t.group);
            }
            if (panelTopTab != null) {
              //Force new position
              //create a shallow copy so we don't mutate the caller's object
              params = Object.assign({}, params, {
                tabIndex: Math.max(0, getPosition(panelTopTab)),
              });
            }
          }
          if (params && typeof params !== "object") {
            return nativeTreeTabs.originalAddTab.call(this, uri, params, ...rest);
          }
          if (params.openerBrowser != null) {
            //Make every tab opened from the always displayed tab to 
            // open in the foreground (browser switch to it)
            let browserContainer = getClosest(params.openerBrowser, ".browserSidebarContainer");
            if (browserContainer && browserContainer.hasAttribute("pinned")) {
              // Force foreground – create a shallow copy so we don't mutate the caller's object
              params = Object.assign({}, params, {
                inBackground: false,
              });
            }
          }
          //Always return the og return value
          return nativeTreeTabs.originalAddTab.call(this, uri, params, ...rest);
        } catch (error) {
          console.error(error);
          return nativeTreeTabs.originalAddTab.apply(this, arguments);
        }
      }

      this.originalRemoveTabs = gBrowser.removeTabs;
      gBrowser.removeTabs = function(tabs, aOptions) {
        try {
          tabs.forEach(function(tab) {
            let previousTab = getPreviousTab(tab);
            if (previousTab && previousTab.hasAttribute("nestTab") && !tabs.includes(previousTab)) {
              let nestTab = previousTab;
              let nextTab = getNextTab(nestTab);
              let nestTabDepth = getTreeDepth(nestTab);
              let tabLeft = false;
              while (nextTab) {
                let nextTabTreeDepth = getTreeDepth(nextTab);
                if (nextTabTreeDepth != null && nextTabTreeDepth <= nestTabDepth) {
                  break;
                }
                if (!tabs.includes(nextTab)) {
                  tabLeft = true;
                  break;
                }
                nextTab = getNextTab(nextTab);
              }
              if (tabLeft == false) {
                let forceMultiselected;
                nativeTreeTabs.tabLeaveStrip(nestTab, forceMultiselected);
                gBrowser.removeTab(nestTab);
              }
            }
          });
          return nativeTreeTabs.originalRemoveTabs.apply(this, arguments);
        } catch (error) {
          console.error(error);
          return nativeTreeTabs.originalRemoveTabs.apply(this, arguments);
        }
      };

      this.originalRemoveTab = gBrowser.removeTab;
      gBrowser.removeTab = function(aTab, aOptions) {
        //Use setSuccessor to set the next tab to focus when the active tab closes
        try {
          function checkForNextNestClose(aTab) {
            //Check if a nest tab last child closes => close it
            let previousTab = getPreviousTab(aTab);
            if (previousTab && previousTab.hasAttribute("nestTab")) {
              let nextTab = getNextTab(aTab);
              if (!nextTab || getTreeDepth(nextTab) == 0) {
                //close nest tab ( no children left)
                setTreeDepth(aTab, 0)
                skipNextMoveCheck(previousTab);
                //move it to not break order on restore
                gBrowser.moveTabToEnd(previousTab);
                removeSkipNextMoveCheck(previousTab);
                gBrowser.removeTab(previousTab);
              }
            }
          }

          function getTabByDirection(aTab, dir) {
            //Don't select another Tab Panel(hidden one) tabs if a not hidden pinned tab exists
            let foundTab = window.gBrowser.tabContainer.findNextTab(aTab, {
              direction: dir,
              wrap: false,
              filter: tab => tabVisibleNoNest(tab) && unloadedCheck(tab) && !tab.hasAttribute("tabPanel-hidden"),
            });
            return foundTab;
          }

          if (aOptions && aOptions.metricsContext && aOptions.metricsContext.telemetrySource == "tab_group") {
            aTab.setAttribute("skipCloseCheck", "");
          }

          checkForNextNestClose(aTab);

          if (aTab.globalPinned && aOptions && nativeTreeTabs.globalTabsClose.value != 3) {
            const gTc = nativeTreeTabs.globalTabsClose.value;
            // Don't allow Global Pinned Tabs to close from middle click and context menu
            if (aOptions.metricsContext && aOptions.metricsContext.isUserTriggered) {
              if ((aOptions.metricsContext.telemetrySource == "middle_click" && gTc != 1) ||
                (aOptions.metricsContext.telemetrySource == "tab_menu" && gTc != 2)) {
                return;
              }
            }
            // 153
            if ((aOptions.triggeringEvent != null && aOptions.triggeringEvent.button == 1 && gTc != 1) ||
              (aOptions.telemetrySource && aOptions.telemetrySource == "tab_strip" && gTc != 2)) {
              return;
            }
          }

          if (aTab.selected) {
            function findPossibleSwitch(aTab, switchOnClose, previousChecked = -1) {
              let previousTab = getPreviousTab(aTab);
              let nextTab = getNextTab(aTab);
              let activeDepth = getTreeDepth(aTab);
              let foundTab;
              let i = 0;

              function findNextTabByCase(aTab, val) {
                let possibleSwitch;
                if (val === 0) {
                  possibleSwitch = nextTab;
                  while (isTab(possibleSwitch)) {
                    if (possibleSwitch.hasAttribute("tabPanel-hidden"))
                      break;
                    let depth = getTreeDepth(possibleSwitch);
                    if (depth <= activeDepth)
                      break;
                    if (unloadedCheck(possibleSwitch) && tabVisibleNoNest(possibleSwitch))
                      return possibleSwitch;
                    possibleSwitch = getNextTab(possibleSwitch);
                  }
                } else if (val === 1) {
                  if (activeDepth > 0) {
                    possibleSwitch = previousTab;
                    while (isTab(possibleSwitch)) {
                      if (possibleSwitch.hasAttribute("tabPanel-hidden"))
                        break;
                      let depth = getTreeDepth(possibleSwitch);
                      if (depth < activeDepth)
                        break;
                      if (depth == activeDepth && unloadedCheck(possibleSwitch) && tabVisibleNoNest(possibleSwitch))
                        return possibleSwitch;
                      possibleSwitch = getPreviousTab(possibleSwitch)
                    }
                  }
                } else if (val === 2) {
                  if (activeDepth > 0) {
                    possibleSwitch = nextTab;
                    while (isTab(possibleSwitch)) {
                      if (possibleSwitch.hasAttribute("tabPanel-hidden"))
                        break;
                      let depth = getTreeDepth(possibleSwitch);
                      if (depth < activeDepth)
                        break;
                      if (depth == activeDepth && unloadedCheck(possibleSwitch) && tabVisibleNoNest(possibleSwitch))
                        return possibleSwitch;
                      possibleSwitch = getNextTab(possibleSwitch);
                    }
                  }
                } else if (val === 3) {
                  if (activeDepth > 0) {
                    possibleSwitch = previousTab;
                    while (isTab(possibleSwitch)) {
                      if (possibleSwitch.hasAttribute("tabPanel-hidden"))
                        break;
                      let depth = getTreeDepth(possibleSwitch);
                      if (depth < activeDepth && unloadedCheck(possibleSwitch) && tabVisibleNoNest(possibleSwitch))
                        return possibleSwitch;
                      if (depth < activeDepth)
                        break;
                      possibleSwitch = getPreviousTab(possibleSwitch)
                    }
                  }
                } else if (val === 4) {
                  possibleSwitch = getTabByDirection(aTab, -1);
                  if (possibleSwitch != null && unloadedCheck(possibleSwitch) && tabVisibleNoNest(possibleSwitch)) {
                    return possibleSwitch;
                  }
                } else if (val === 5) {
                  possibleSwitch = getTabByDirection(aTab, 1);
                  if (possibleSwitch != null && unloadedCheck(possibleSwitch) && tabVisibleNoNest(possibleSwitch)) {
                    return possibleSwitch;
                  }
                } else if (val === 6 || val === 7) {
                  let source = (val === 7) ? nativeTreeTabs.selectedPanel.previousSelectedTab : nativeTreeTabs.previousSelectedTab;
                  let pSTab = source.pop();
                  while (source.length > 0 && (pSTab == null || pSTab === aTab || !window.gBrowser.tabs.includes(pSTab))) {
                    pSTab = source.pop();
                  }
                  if (pSTab && pSTab != aTab && !pSTab.closing && unloadedCheck(pSTab) && tabVisibleNoNest(pSTab)) {
                    return pSTab;
                  }
                } else if (val === 8) {
                  possibleSwitch = previousTab;
                  while (isTab(possibleSwitch)) {
                    if (possibleSwitch.hasAttribute("tabPanel-hidden"))
                      break;
                    let depth = getTreeDepth(possibleSwitch);
                    if (depth == 0 && unloadedCheck(possibleSwitch) && tabVisibleNoNest(possibleSwitch))
                      return possibleSwitch;
                    possibleSwitch = getPreviousTab(possibleSwitch)
                  }
                } else if (val === 9) {
                  possibleSwitch = nextTab;
                  while (isTab(possibleSwitch)) {
                    if (possibleSwitch.hasAttribute("tabPanel-hidden"))
                      break;
                    let depth = getTreeDepth(possibleSwitch);
                    if (depth == 0 && unloadedCheck(possibleSwitch) && tabVisibleNoNest(possibleSwitch))
                      return possibleSwitch;
                    possibleSwitch = getNextTab(possibleSwitch)
                  }
                }
              }
              while (foundTab == null && i < switchOnClose.length - 1) {
                foundTab = findNextTabByCase(aTab, parseInt(switchOnClose[i], 10));
                i++;
              }
              return foundTab;
            }
            let switchOnClose = nativeTreeTabs.switchOnClose.value;
            switchOnClose = switchOnClose.split(",");
            let findTab = findPossibleSwitch(aTab, switchOnClose);
            if (findTab != null) {
              gBrowser.setSuccessor(aTab, findTab);
            } else {
              // possible last tab on active Panel case
              // show previous active Panel on close
              let nextTab = getNextTab(aTab);
              let nextTabNextTab = (nextTab) ? getNextTab(nextTab) : null;
              if (aTab._nttInitialized && nextTab && !nextTab._nttInitialized && (nextTabNextTab == null || nextTabNextTab._nttInitialized)) {
                // (avoid messing in tab replaced case)
              } else {
                let toShow = null;
                if (nativeTreeTabs.previousSelectedPanel != null && nativeTreeTabs.tabPanels.includes(nativeTreeTabs.previousSelectedPanel)) {
                  // focus previous active Panel (if existing)
                  toShow = nativeTreeTabs.previousSelectedPanel;
                } else if (nativeTreeTabs.tabPanels.length > 1) {
                  // focus previous in array or first one
                  let possibleIndex = nativeTreeTabs.tabPanels.indexOf(nativeTreeTabs.selectedPanel) - 1;
                  // (only no-negative check is actually necessary)
                  possibleIndex = (possibleIndex >= 0 && possibleIndex < nativeTreeTabs.tabPanels.length) ? possibleIndex : 0;
                  toShow = nativeTreeTabs.tabPanels[possibleIndex];
                } else {
                  if (gBrowser.tabs.length == 2) {
                    let otherTab = gBrowser.tabs.filter(tab => tab != aTab)[0];
                    // worst case (only a Nest no parent tab open?)
                    // open a new tab
                    if (otherTab.hasAttribute("nestTab")) {
                      let tab = window.gBrowser.addTab(
                        window.BROWSER_NEW_TAB_URL, {
                          triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal(),
                        }
                      );
                      if (!tab) {
                        throw new Error("Could not open new tab.");
                      }
                      gBrowser.selectedTab = tab;
                    }
                  }
                }
                if (toShow != null) {
                  nativeTreeTabs.tabPanelShow(toShow);
                }
              }
            }
          }

          if (aTab.hasAttribute("twisted-root") && aOptions && aOptions.metricsContext && aOptions.metricsContext && aOptions.metricsContext.telemetrySource &&
            gBrowser.TabMetrics.METRIC_SOURCE.MIDDLE_CLICK == aOptions.metricsContext.telemetrySource) {
            nativeTreeTabs.removeTree(aTab);
            return;
          }

          return nativeTreeTabs.originalRemoveTab.apply(this, arguments);

        } catch (error) {
          console.error(error);
          return nativeTreeTabs.originalRemoveTab.apply(this, arguments);
        }
      };

      // swapBrowsersAndCloseOther
      //Tab group transfer to another window
      this.originalAdoptTabGroup = gBrowser.adoptTabGroup;
      gBrowser.adoptTabGroup = function(group, {
        elementIndex,
        tabIndex,
        selectTab
      } = {}) {
        try {
          group.tabs.forEach(function(t) {
            skipNextMoveCheck(t);
            //get a bogus value to adopt the selected Panel and not a previous one
            setCustomTabValue(t, "draggedFromWindow", "a");
          });
          let toReturn = nativeTreeTabs.originalAdoptTabGroup.apply(this, arguments);
          group.tabs.forEach(function(t) {
            removeSkipNextMoveCheck(t);
            deleteCustomTabValue(t, "draggedFromWindow");
          });
          return toReturn;
        } catch (error) {
          console.error(error);
          return nativeTreeTabs.originalAdoptTabGroup.apply(this, arguments);
        }
      };
      this.originalReplaceGroupWithWindow = gBrowser.replaceGroupWithWindow;
      gBrowser.replaceGroupWithWindow = function(group, {
        metricsContext
      } = {}) {
        try {
          group.tabs.forEach(function(t) {
            skipNextMoveCheck(t);
            setCustomTabValue(t, "draggedFromWindow", window.docShell.outerWindowID.toString());
          });
          let toReturn = nativeTreeTabs.originalReplaceGroupWithWindow.apply(this, arguments);
          group.tabs.forEach(function(t) {
            removeSkipNextMoveCheck(t);
            // deleteCustomTabValue(t, "draggedFromWindow");
          });
          return toReturn;
        } catch (error) {
          console.error(error);
          return nativeTreeTabs.originalReplaceGroupWithWindow.apply(this, arguments);
        }
      };

      //Tab pinning
      this.originalPinTab = gBrowser.pinTab;
      gBrowser.pinTab = function(aTab, options) {
        try {
          if (aTab.hasAttribute("nestTab")) {
            return;
          }
          removeTreeOutline(getPosition(aTab), aTab);
          nativeTreeTabs.tabLeaveStrip(aTab);
          setTreeDepth(aTab, 0);
          if (getPosition(aTab) != 0) {
            skipNextMoveCheck(aTab);
          }
          let toReturn = nativeTreeTabs.originalPinTab.apply(this, arguments);

          if (aTab.hasAttribute("panel-id")) {
            //move it according to its Tab Panel Index
            let aTabTabPanelId = aTab.getAttribute("panel-id");
            let aTabTabPanelIndex = nativeTreeTabs.tabPanels.findIndex(x => x.id.toString() === aTabTabPanelId);
            moveTabsAccordingToTheirPanelIndex(getPreviousTab(aTab), [aTab], aTabTabPanelId, aTabTabPanelIndex);
          }
          removeSkipNextMoveCheck(aTab);

          if (aTab._currentDomain != null && aTab._currentDomain != "about:blank") {
            setCustomTabValue(aTab, "lastDomain", aTab._currentDomain);
          }

          return toReturn;
        } catch (error) {
          console.error(error);
          return nativeTreeTabs.originalPinTab.apply(this, arguments);
        }
      };

      // Don't allow Global Pinned Tabs to be unpinned...
      this.originalUnpinTab = gBrowser.unpinTab;
      gBrowser.unpinTab = function(aTab, {
        metricsContext = this.TabMetrics.UNKNOWN_CONTEXT
      } = {}) {
        try {
          if (aTab.globalPinned && metricsContext && metricsContext.telemetrySource == "drag") {
            return;
          }
          return nativeTreeTabs.originalUnpinTab.apply(this, arguments);
        } catch (error) {
          console.error(error);
          return nativeTreeTabs.originalUnpinTab.apply(this, arguments);
        }
      };

      this.originalReplaceTabWithWindow = gBrowser.replaceTabWithWindow;
      gBrowser.replaceTabWithWindow = function(
        aTab, {
          replaceLastTab = false,
          extraOptions = null,
          ...features
        } = {}
      ) {
        try {
          if (aTab && aTab.globalPinned && features != null && features.metricsContext != null && features.metricsContext.telemetrySource == "drag") {
            return;
          }
          return nativeTreeTabs.originalReplaceTabWithWindow.apply(this, arguments);

        } catch (error) {
          console.error(error);
          return nativeTreeTabs.originalReplaceTabWithWindow.apply(this, arguments);
        }
      };

      //Used for right click mouseover selected
      let _contextTabs = TabContextMenu.contextTabs || null;
      Object.defineProperty(TabContextMenu, "contextTabs", {
        configurable: true,
        enumerable: true,
        get() {
          return _contextTabs;
        },
        set(value) {
          try {
            if (nativeTreeTabs.hoverTabs.length > 1) {
              _contextTabs = nativeTreeTabs.getHoverTabsSorted();
            } else {
              _contextTabs = value;
            }
          } catch (error) {
            _contextTabs = value;
            console.error(error);
          }
        }
      });
      let _multiselected = TabContextMenu.multiselected || null;
      Object.defineProperty(TabContextMenu, "multiselected", {
        configurable: true,
        enumerable: true,
        get() {
          return _multiselected;
        },
        set(value) {
          try {
            if (nativeTreeTabs.hoverTabs.length > 1) {
              _multiselected = true;
            } else {
              _multiselected = value;
            }
          } catch (error) {
            _multiselected = value;
            console.error(error);
          }
        }
      });
      const originalClearMultiSelectedTabs = gBrowser.clearMultiSelectedTabs;
      gBrowser.clearMultiSelectedTabs = function() {
        nativeTreeTabs.clearHoverTabs();
        return originalClearMultiSelectedTabs.apply(this, arguments)
      };
      const proto = Object.getPrototypeOf(gBrowser);
      const originalDesc = Object.getOwnPropertyDescriptor(proto, "selectedTabs");
      if (!originalDesc || typeof originalDesc.get !== "function") {
        console.error("selectedTabs is not a getter on gBrowser");
      } else {
        const originalGet = originalDesc.get;
        const originalSet = originalDesc.set;
        Object.defineProperty(gBrowser, "selectedTabs", {
          configurable: true,
          enumerable: true,
          get() {
            try {
              if (nativeTreeTabs.hoverTabs.length > 1) {
                return nativeTreeTabs.getHoverTabsSorted();
              }
            } catch (error) {
              console.error(error);
            }
            return originalGet.call(this);
          },
          set(tabs) {
            return originalSet.call(this, tabs);
          }
        });
      }
      // make activating a tab group to not select
      // the nest tab at top if it exists
      let groupProto = customElements.get("tab-group").prototype;
      groupProto.select = function() {
        this.collapsed = false;
        if (gBrowser.selectedTab.group == this) {
          return;
        }
        let index = 0;
        while (this.tabs[index] && (this.tabs[index].hasAttribute("nestTab") || getCustomTabValue(this.tabs[index], "nestTab") != "") && window.nativeTreeTabs._initialized) {
          index++;
        }
        if (this.tabs[index]) {
          gBrowser.selectedTab = this.tabs[index];
        } else if (this.tabs.length > 0) {
          let newTab = window.gBrowser.addTab(
            window.BROWSER_NEW_TAB_URL, {
              triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal(),
            }
          );
          window.gBrowser.moveTabToExistingGroup(newTab, this);
          setOpener(newTab, this.tabs[(this.tabs.length - 1)]);
          setTreeDepth(newTab, getTreeDepth(this.tabs[(this.tabs.length - 1)]) + 1);
          gBrowser.selectedTab = newTab;
        }
      };

      //Overwrite add, unsplit and tab reverse functions of the splitview object
      function getFirstSplitViewTabChildren(t, setSecondTabAsNewTwistedRoot = null) {
        let firstChildren = [];
        const tDepth = getTreeDepth(t);
        const firstTabId = t.tabs[0].getAttribute("tree-id");
        if (tDepth == null) {
          return firstChildren;
        }
        let nextTab = getNextTab(t);
        while (isTab(nextTab)) {
          let nextDepth = getTreeDepth(nextTab);
          if (nextDepth == null || nextDepth <= tDepth) {
            break;
          }
          if (nextTab.getAttribute("opener-id") == firstTabId) {
            firstChildren.push(nextTab);
            nextTab.setAttribute("saveDepthLevel", nextDepth);
            let childDepth = getTreeDepth(nextTab);
            nextTab = getNextTab(nextTab);
            while (isTab(nextTab)) {
              nextDepth = getTreeDepth(nextTab);
              if (nextDepth == null || nextDepth <= childDepth) {
                break;
              }
              nextTab.setAttribute("saveDepthLevel", nextDepth);
              firstChildren.push(nextTab);
              nextTab = getNextTab(nextTab);
            }
          } else {
            if (setSecondTabAsNewTwistedRoot != null) {
              nextTab.setAttribute("hidden-child-rootID", setSecondTabAsNewTwistedRoot);
              setCustomTabValue(nextTab, "hidden-child-rootID", setSecondTabAsNewTwistedRoot);
            }
            nextTab = getNextTab(nextTab);
          }
        }
        return firstChildren;
      }

      function maybeMoveSplitChildren(children, aTab) {
        if (children != null && children.length > 0) {
          children.forEach(function(cTab) {
            setTreeDepth(cTab, cTab.getAttribute("saveDepthLevel"));
            cTab.removeAttribute("saveDepthLevel");
            skipNextMoveCheck(cTab);
          }, this);
          gBrowser.moveTabsAfter(children, aTab, {
            metricsContext: gBrowser.TabMetrics.userTriggeredContext(
              gBrowser.TabMetrics.METRIC_SOURCE.DRAG_AND_DROP
            )
          });
          children.forEach(function(cTab) {
            removeSkipNextMoveCheck(cTab);
          }, this);
        }
      }

      let splitviewsProto = customElements.get("tab-split-view-wrapper").prototype;
      //splitview separation
      let originalUnsplitTabs = splitviewsProto.unsplitTabs;
      splitviewsProto.unsplitTabs = function(trigger = null) {
        try {
          if (window.nativeTreeTabs._initialized == false) {
            return originalUnsplitTabs.apply(this, arguments);
          }
          //moves the children of each of the two tabs under their correct parent
          let saveFirstTabChildren;
          let firstTab, secondTab;
          let makeSecondTabTwistedRoot;

          if (this.tabs != null && this.tabs.length > 1 && this.tabs[0] != null) {
            firstTab = this.tabs[0];
            secondTab = this.tabs[1];
            if (firstTab.hasAttribute("twisted-root") && this.tabs[1] != null) {
              //If the tree was collapsed make sure both tabs are set
              // as collapsed roots
              makeSecondTabTwistedRoot = secondTab.getAttribute("tree-id");
            }
            saveFirstTabChildren = getFirstSplitViewTabChildren(this, makeSecondTabTwistedRoot);
          }


          this.tabs.forEach(function(sTab) {
            skipNextMoveCheck(sTab);
          }, this);

          let toReturn = originalUnsplitTabs.apply(this, arguments);

          this.tabs.forEach(function(sTab) {
            removeSkipNextMoveCheck(sTab);
          }, this);

          maybeMoveSplitChildren(saveFirstTabChildren, firstTab);

          if (makeSecondTabTwistedRoot != null) {
            const secondTabNextTab = getNextTab(secondTab);
            if (secondTabNextTab && getTreeDepth(secondTabNextTab) > getTreeDepth(secondTab)) {
              secondTab.setAttribute("twisted-root", "");
              setCustomTabValue(secondTab, "twisted-root", 'true');
              restoreCount(secondTab);
            }
            if (saveFirstTabChildren.length < 1) {
              unsetAsTwistedRoot(firstTab);
            } else {
              restoreCount(firstTab);
            }
          }

          return toReturn;
        } catch (error) {
          console.error(error);
          return originalUnsplitTabs.apply(this, arguments);
        }
      };

      let originalReverseTabs = splitviewsProto.reverseTabs;
      splitviewsProto.reverseTabs = function(trigger = null) {
        try {
          if (window.nativeTreeTabs._initialized == false) {
            return originalReverseTabs.apply(this, arguments);
          }
          if (this.tabs.length > 1 && this.tabs[0].hasAttribute("twisted-root")) {
            nativeTreeTabs.toggleTwist(this.tabs[0]);
          }
          this.tabs.forEach(function(sTab) {
            skipNextMoveCheck(sTab);
          }, this);
          let toReturn = originalReverseTabs.apply(this, arguments);
          this.tabs.forEach(function(sTab) {
            removeSkipNextMoveCheck(sTab);
          }, this);
          return toReturn;
        } catch (error) {
          console.error(error);
          return originalReverseTabs.apply(this, arguments);
        }
      };

      //split view creation
      //move children of both tabs under the combined tab
      let originalAddTabs = splitviewsProto.addTabs;
      splitviewsProto.addTabs = function(tabs, {
        isSessionRestore = false,
        indexOfReplacedTab = -1
      } = {}) {
        try {
          if (window.nativeTreeTabs._initialized == false) {
            return originalAddTabs.apply(this, arguments);
          }
          let splitDepth, movingTab, movingOldPosition, movingOldDepth, insertBefore, insertOldPosition, insertOldDepth, isAncestor;
          let replacingTab = false;
          tabs.forEach(function forceUnCollapse(t) {
            //force uncollapse trees
            if (t.hasAttribute("twisted-root")) {
              nativeTreeTabs.toggleTwist(t);
            }
          });
          if (indexOfReplacedTab > -1 && this.tabs.length > 0 && tabs.length == 1 && !tabs[0].pinned) {
            replacingTab = true;
            movingTab = tabs[0];
            movingOldPosition = getPosition(movingTab);
            movingOldDepth = getTreeDepth(movingTab);
            insertBefore = this.tabs[0];
            insertOldPosition = getPosition(insertBefore);
            insertOldDepth = getTreeDepth(insertBefore);

            function makeSureOpenerIsSet(t) {
              let tDepth = getTreeDepth(t);
              let tNext = getNextTab(t);
              while (tNext) {
                let tNextDepth = getTreeDepth(tNext);
                if (tDepth == null || tNextDepth <= tDepth) {
                  break;
                }
                if (tNextDepth == tDepth + 1) {
                  setOpener(tNext, t);
                }
                tNext = getNextTab(tNext);
              }
            }
            isAncestor = (checkIfIsAncestor(insertBefore, movingTab)) ?
              true : false;
            skipNextMoveCheck(movingTab);
            makeSureOpenerIsSet(movingTab);
          }
          if (this.tabs.length > 0) {
            splitDepth = getTreeDepth(this.tabs[0]);
          }
          let toReturn = originalAddTabs.apply(this, arguments);
          this.tabs.forEach(function(sTab) {
            if (splitDepth != null && getTreeDepth(sTab) != splitDepth)
              setTreeDepth(sTab, splitDepth);
          }, this);
          if (replacingTab) {
            removeSkipNextMoveCheck(movingTab);
            if (isAncestor) {
              nativeTreeTabs.updateChildrenFromIndex(insertBefore, insertOldPosition, getPosition(insertBefore), insertOldDepth, false, false, true);
            }
            nativeTreeTabs.updateChildrenFromIndex(movingTab, movingOldPosition, getPosition(movingTab), movingOldDepth, false, false, true);
          }
          return toReturn;
        } catch (error) {
          console.error(error);
          return originalAddTabs.apply(this, arguments);
        }
      };

      //tab context menu enable split view for pinned
      this.originalUpdateContextMenu = TabContextMenu.updateContextMenu;
      TabContextMenu.updateContextMenu = function(aPopupMenu) {
        try {
          let toReturn = nativeTreeTabs.originalUpdateContextMenu.apply(this, arguments);
          let splitViewEnabled = Services.prefs.getBoolPref(
            "browser.tabs.splitView.enabled",
            false
          );
          if (splitViewEnabled != false) {
            let contextMoveTabToNewSplitView = document.getElementById(
              "context_moveTabToSplitView"
            );
            if (contextMoveTabToNewSplitView.disabled == true) {
              let pinnedTabs = this.contextTabs.filter(t => t.pinned);
              if (pinnedTabs.length) {
                let customizeTabs = this.contextTabs.filter(t =>
                  t.hasAttribute("customizemode"));
                contextMoveTabToNewSplitView.disabled =
                  TabContextMenu.contextTabs.length > 2 ||
                  customizeTabs.length;
              }
            }
          }
          return toReturn;
        } catch (error) {
          console.error(error);
          return nativeTreeTabs.originalUpdateContextMenu.apply(this, arguments);
        }
      };

      //Split View creation
      this.originalAddTabSplitView = gBrowser.addTabSplitView;
      if (AppConstants.MOZ_APP_BASENAME != "Floorp") {
        gBrowser.addTabSplitView = function(tabsToAdd, {
          insertBefore,
          trigger,
        }) {
          try {
            let pinnedTabs = tabsToAdd.filter(t => t.pinned);
            pinnedTabs.forEach(function(t) {
              gBrowser.unpinTab(t);
            });
            // nativeTreeTabs.moveSplitView(tabsToAdd, insertBefore);
            tabsToAdd.forEach(function(t) {
              skipNextMoveCheck(t);
            });
            let moveSecondTabChildren = false;
            let movingOldPosition, movingOldDepth, insertOldPosition, insertOldDepth;
            let movingTab = tabsToAdd.find(t => t != insertBefore);
            let isAncestor = (tabsToAdd.length > 1 && checkIfIsAncestor(insertBefore, movingTab)) ?
              true : false;
            let firstTreeDepth = isAncestor ? getTreeDepth(movingTab) : getTreeDepth(insertBefore);

            if (tabsToAdd.length > 1) {
              // nativeTreeTabs.tabLeaveStrip(tabsToAdd[1]);
              moveSecondTabChildren = true;
              movingOldPosition = getPosition(movingTab);
              movingOldDepth = getTreeDepth(movingTab);
              insertOldPosition = getPosition(insertBefore);
              insertOldDepth = getTreeDepth(insertBefore);

              function makeSureOpenerIsSet(t) {
                const tDepth = getTreeDepth(t);
                let tNext = getNextTab(t);
                while (tNext) {
                  let tNextDepth = getTreeDepth(tNext);
                  if (tDepth == null || tNextDepth <= tDepth) {
                    break;
                  }
                  if (tNextDepth == tDepth + 1) {
                    setOpener(tNext, t);
                  }
                  tNext = getNextTab(tNext);
                }
              }
              tabsToAdd.forEach(makeSureOpenerIsSet);
            }

            let toReturn = nativeTreeTabs.originalAddTabSplitView.apply(this, arguments);

            tabsToAdd.forEach(function(t) {
              setTreeDepth(t, firstTreeDepth);
              removeSkipNextMoveCheck(t);
            });
            if (isAncestor) {
              nativeTreeTabs.updateChildrenFromIndex(insertBefore, insertOldPosition, getPosition(insertBefore), insertOldDepth, false, false, true);
            }
            if (moveSecondTabChildren) {
              nativeTreeTabs.updateChildrenFromIndex(movingTab, movingOldPosition, getPosition(movingTab), movingOldDepth, false, false, true);
            }
            // if(tabsToAdd[0]&& tabsToAdd[0].splitview)
            // tabsToAdd[0].splitview.addEventListener("dragend", window.nativeTreeTabs);
            // aTab.addEventListener("dragstart", this);
            return toReturn;
          } catch (error) {
            console.error(error);
            return nativeTreeTabs.originalAddTabSplitView.apply(this, arguments);
          }
        };
      }
      //Multiselect ignore hidden tabs
      this.originalAddToMultiSelectedTabs = gBrowser.addToMultiSelectedTabs;
      gBrowser.addToMultiSelectedTabs = function(aTab) {
        try {
          if (isHidden(aTab))
            return;
          return nativeTreeTabs.originalAddToMultiSelectedTabs.apply(this, arguments);
        } catch (error) {
          console.error(error);
          return nativeTreeTabs.originalAddToMultiSelectedTabs.apply(this, arguments);
        }
      };

      // Don't select Global Pinned Tabs
      this.originalSelectAllTabs = gBrowser.selectAllTabs;
      gBrowser.selectAllTabs = function() {
        try {
          let visibleTabs = this.visibleTabs.filter(t => !t.globalPinned);
          this.addRangeToMultiSelectedTabs(
            visibleTabs[0],
            visibleTabs[visibleTabs.length - 1]
          );
        } catch (error) {
          console.error(error);
          return nativeTreeTabs.originalSelectAllTabs.apply(this, arguments);
        }
      };

      //Ctrl + Tab don't cycle Panel tabs
      //(don't select next Panel tabs if locked)
      this.originalAdvanceSelectedTab = gBrowser.tabContainer.advanceSelectedTab;
      gBrowser.tabContainer.advanceSelectedTab = function(aDir, aWrap) {
        try {
          let {
            ariaFocusedItem
          } = this;
          let startTab = ariaFocusedItem;
          if (!ariaFocusedItem || !this.allTabs.includes(ariaFocusedItem)) {
            startTab = this.selectedItem;
          }
          if (!startTab) {
            return nativeTreeTabs.originalAdvanceSelectedTab.apply(this, arguments);
          }
          if (nativeTreeTabs.lockCtrlTabInPanel.value === false) {
            //Cycles all Tab Panels
            let nextTab;
            if (startTab.pinned) {
              nextTab = this.findNextTab(startTab, {
                direction: aDir,
                wrap: false,
                filter: tab => (tabVisibleNoNest(tab) || inNoCollapsedGroup(tab)) && unloadedCheck(tab) && !tab.hasAttribute("tabPanel-hidden"),
              });
            } else {
              // nextTab = (aDir == 1) ? (getNextTab(startTab) : getPreviousTab(startTab);
              nextTab = this.findNextTab(startTab, {
                direction: aDir,
                wrap: false,
                filter: tab => tabVisibleNoNest(tab) && unloadedCheck(tab),
              });
            }
            let startTabPanelId = startTab.getAttribute("panel-id");
            if (nextTab == null || (nextTab.hasAttribute("panel-id") && nextTab.getAttribute("panel-id") != startTabPanelId)) {
              //Move from last tab of Panel to the first tab of the next one INCLUDING pinned tabs
              let startTabPanelIndex = nativeTreeTabs.tabPanels.findIndex(x => x.id.toString() === startTabPanelId);
              if (aDir == -1) {
                //possible pin tab on Panel still exists
                //only on up direction check
                //(pins are on top)
                let possiblePin = this.findNextTab(startTab, {
                  direction: aDir,
                  wrap: false,
                  filter: tab => (tabVisibleNoNest(tab) || inNoCollapsedGroup(tab)) && unloadedCheck(tab) && tab.getAttribute("panel-id") === startTabPanelId,
                });
                if (possiblePin == null) {
                  possiblePin = this.findNextTab(startTab, {
                    direction: aDir,
                    wrap: false,
                    filter: tab => (tabVisibleNoNest(tab) || inNoCollapsedGroup(tab)) && tab.getAttribute("panel-id") === startTabPanelId,
                  });
                }
                if (possiblePin && possiblePin != startTab) {
                  this._selectNewTab(possiblePin, aDir, aWrap);
                  return;
                }
              }
              let nextPanelId;
              let nextPanelIndex;
              if (aDir == 1) {
                nextPanelIndex = (startTabPanelIndex === nativeTreeTabs.tabPanels.length - 1) ? 0 : startTabPanelIndex + 1;
              } else {
                nextPanelIndex = (startTabPanelIndex === 0) ? nativeTreeTabs.tabPanels.length - 1 : startTabPanelIndex - 1;
              }
              while (nextPanelIndex != startTabPanelIndex) {
                let nextPanelTab;
                nextPanelId = nativeTreeTabs.tabPanels[nextPanelIndex].id.toString();
                if (aDir == 1) {
                  nextPanelTab = this.allTabs.find(tab => (tabVisibleNoNest(tab) || inNoCollapsedGroup(tab)) && unloadedCheck(tab) && tab.getAttribute("panel-id") === nextPanelId);
                  if (nextPanelTab == null) {
                    nextPanelTab = this.allTabs.find(tab => visibleNoNestOrInGroup(tab) && unloadedCheck(tab) && tab.getAttribute("panel-id") === nextPanelId);
                  }
                } else {
                  nextPanelTab = this.allTabs.findLast(tab => (tabVisibleNoNest(tab) || inNoCollapsedGroup(tab)) && unloadedCheck(tab) && tab.getAttribute("panel-id") === nextPanelId);
                  if (nextPanelTab == null) {
                    nextPanelTab = this.allTabs.findLast(tab => visibleNoNestOrInGroup(tab) && unloadedCheck(tab) && tab.getAttribute("panel-id") === nextPanelId);
                  }
                }
                if (nextPanelTab && nextPanelTab != startTab) {
                  this._selectNewTab(nextPanelTab, aDir, aWrap);
                  return;
                }
                if (aDir == 1) {
                  nextPanelIndex++;
                } else {
                  nextPanelIndex--;
                }
                if (nextPanelIndex == nativeTreeTabs.tabPanels.length) {
                  nextPanelIndex = 0;
                } else if (nextPanelIndex == -1) {
                  nextPanelIndex = nativeTreeTabs.tabPanels.length - 1;
                }
              }
            }
            // if (startTab.pinned) {
            //   if (nextTab && nextTab != startTab) {
            //     this._selectNewTab(nextTab, aDir, aWrap);
            //     return;
            //   }
            //   return;
            // }
          }
          let newTab = null;
          if (startTab && startTab.hidden) {
            if (aDir == 1) {
              newTab = this.allTabs.find(tab => tabVisibleNoNest(tab) && !tab.hasAttribute("tabPanel-hidden"));
            } else {
              newTab = this.allTabs.findLast(tab => tabVisibleNoNest(tab) && !tab.hasAttribute("tabPanel-hidden"));
            }
          } else {
            newTab = this.findNextTab(startTab, {
              direction: aDir,
              wrap: aWrap,
              filter: tab => tabVisibleNoNest(tab) && unloadedCheck(tab) && !tab.hasAttribute("tabPanel-hidden"),
            });
            if (newTab == null) {
              newTab = this.findNextTab(startTab, {
                direction: aDir,
                wrap: true,
                filter: tab => tabVisibleNoNest(tab) && unloadedCheck(tab) && !tab.hasAttribute("tabPanel-hidden"),
              });
            }
          }
          if (newTab && newTab != startTab) {
            this._selectNewTab(newTab, aDir, aWrap);
          }
        } catch (error) {
          console.error(error);
          return nativeTreeTabs.originalAdvanceSelectedTab.apply(this, arguments);
        }
      };

      this.original_findTabToBlurTo = gBrowser._findTabToBlurTo;
      gBrowser._findTabToBlurTo = function(aTab, aExcludeTabs = []) {
        try {
          if (!aTab.selected) {
            return null;
          }
          if (FirefoxViewHandler.tab) {
            aExcludeTabs.push(FirefoxViewHandler.tab);
          }

          let excludeTabs = new Set(aExcludeTabs);
          // If this tab has a successor, it should be selectable, since
          // hiding or closing a tab removes that tab as a successor.
          // FF 159+ fix
          let successor = (typeof gBrowser.getSuccessor == "function") ? gBrowser.getSuccessor(aTab) : aTab.successor;
          if (successor && !excludeTabs.has(successor)) {
            return successor;
          }

          if (aTab && aTab.owner != null && tabVisibleNoNest(aTab.owner) &&
            !excludeTabs.has(aTab.owner) &&
            Services.prefs.getBoolPref("browser.tabs.selectOwnerOnClose")
          ) {
            return aTab.owner;
          }
          // Try to find a remaining tab that comes after the given tab
          let remainingTabs = Array.prototype.filter.call(
            this.visibleTabs,
            tab => !excludeTabs.has(tab) && !tab.hasAttribute("nestTab"),
          );
          if (Services.prefs.getBoolPref("browser.tabs.selectMRUOnClose", false)) {
            let mruTab = remainingTabs
              .filter(t => t !== aTab)
              .reduce(
                (best, t) =>
                !best || t.lastAccessed > best.lastAccessed ? t : best,
                null
              );
            if (mruTab) {
              return mruTab;
            }
          }
          let tab = this.tabContainer.findNextTab(aTab, {
            direction: 1,
            filter: _tab => remainingTabs.includes(_tab) && unloadedCheck(_tab) && !_tab.hasAttribute("tabPanel-hidden"),
          });
          if (tab == null) {
            tab = this.tabContainer.findNextTab(aTab, {
              direction: -1,
              filter: _tab => remainingTabs.includes(_tab) && unloadedCheck(_tab) && !_tab.hasAttribute("tabPanel-hidden"),
            });
          }
          if (tab) {
            return tab;
          }
          // If no qualifying visible tab was found, see if there is a tab in
          // a collapsed tab group that could be selected.
          let eligibleTabs = new Set(this.tabsInCollapsedTabGroups.filter(t => !t.hasAttribute("nestTab"))).difference(
            excludeTabs
          );
          tab = this.tabContainer.findNextTab(aTab, {
            direction: 1,
            filter: _tab => eligibleTabs.has(_tab) && unloadedCheck(_tab) && !_tab.hasAttribute("tabPanel-hidden"),
          });
          if (!tab) {
            tab = this.tabContainer.findNextTab(aTab, {
              direction: -1,
              filter: _tab => eligibleTabs.has(_tab) && unloadedCheck(_tab) && !_tab.hasAttribute("tabPanel-hidden"),
            });
          }
          if (tab) {
            return tab;
          }
          tab = this.tabContainer.findNextTab(aTab, {
            direction: -1,
            filter: _tab => remainingTabs.includes(_tab),
          });
          if (!tab) {
            tab = this.tabContainer.findNextTab(aTab, {
              direction: 1,
              filter: _tab => remainingTabs.includes(_tab),
            });
          }
          if (tab) {
            return tab;
          }
          tab = this.tabContainer.findNextTab(aTab, {
            direction: -1,
            filter: _tab => eligibleTabs.has(_tab),
          });
          if (!tab) {
            tab = this.tabContainer.findNextTab(aTab, {
              direction: 1,
              filter: _tab => eligibleTabs.has(_tab),
            });
          }
          return tab;
        } catch (error) {
          console.error(error);
          return nativeTreeTabs.original_findTabToBlurTo.apply(this, arguments);
        }
      };

      //Close pinned tab from keyboard selects next in Panel if possible
      // OG function selects next tab
      this.originalCloseTabOrWindow = BrowserCommands.closeTabOrWindow;
      BrowserCommands.closeTabOrWindow = function(aEvent) {
        try {
          if (aEvent &&
            (aEvent.ctrlKey || aEvent.metaKey || aEvent.altKey) &&
            gBrowser.selectedTab.pinned
          ) {
            gBrowser.tabContainer.advanceSelectedTab(1, true);
            return;
          }
          return nativeTreeTabs.originalCloseTabOrWindow.apply(this, arguments);
        } catch (error) {
          console.error(error);
          return nativeTreeTabs.originalCloseTabOrWindow.apply(this, arguments);
        }
      };

      this.original_getTabsToTheEndFrom = gBrowser._getTabsToTheEndFrom;
      gBrowser._getTabsToTheEndFrom = function(aTab) {
        try {
          let tabsToEnd = [];
          if (!tabVisible(aTab)) {
            return tabsToEnd;
          }
          let tabs = this.openTabs;
          for (let i = tabs.length - 1; i >= 0; --i) {
            if (tabs[i] == aTab) {
              break;
            }
            // Ignore pinned and hidden tabs.
            if (tabs[i].pinned || tabs[i].hidden || tabs[i].hasAttribute("tabPanel-hidden")) {
              continue;
            }
            // In a multi-select context, select all unselected tabs
            // starting from the context tab.
            if (multiSelected(aTab) && multiSelected(tabs[i])) {
              continue;
            }
            tabsToEnd.push(tabs[i]);
          }
          return tabsToEnd;
        } catch (error) {
          console.error(error);
          return nativeTreeTabs.original_getTabsToTheEndFrom.apply(this, arguments);
        }
      };

      this.original_getTabsToTheStartFrom = gBrowser._getTabsToTheStartFrom;
      gBrowser._getTabsToTheStartFrom = function(aTab) {
        try {
          let tabsToStart = [];
          if (!tabVisible(aTab)) {
            return tabsToStart;
          }
          let tabs = this.openTabs;
          for (let i = 0; i < tabs.length; ++i) {
            if (tabs[i] == aTab) {
              break;
            }
            // Ignore pinned and hidden tabs.
            if (tabs[i].pinned || tabs[i].hidden || tabs[i].hasAttribute("tabPanel-hidden")) {
              continue;
            }
            // In a multi-select context, select all unselected tabs
            // starting from the context tab.
            if (multiSelected(aTab) && multiSelected(tabs[i])) {
              continue;
            }
            tabsToStart.push(tabs[i]);
          }
          return tabsToStart;
        } catch (error) {
          console.error(error);
          return nativeTreeTabs.original_getTabsToTheStartFrom.apply(this, arguments);
        }
      };

      this.originalRemoveAllTabsBut = gBrowser.removeAllTabsBut;
      gBrowser.removeAllTabsBut = function(aTab, aParams = {}) {
        try {
          let {
            skipWarnAboutClosingTabs = false,
              skipPinnedOrSelectedTabs = true,
          } = aParams;

          /** @type {function(MozTabbrowserTab):boolean} */
          let filterFn;

          // If enabled also filter by selected or pinned state.
          if (skipPinnedOrSelectedTabs) {
            if (aTab != null && multiSelected(aTab)) {
              filterFn = tab => !multiSelected(tab) && !tab.pinned && tabVisible(tab) && !tab.hasAttribute("tabPanel-hidden");
            } else {
              filterFn = tab => tab != aTab && !tab.pinned && tabVisible(tab) && !tab.hasAttribute("tabPanel-hidden");
            }
          } else {
            // Exclude just aTab from being removed.
            filterFn = tab => tab != aTab;
          }

          let tabsToRemove = this.openTabs.filter(filterFn);

          // If enabled show the tab close warning.

          const toPass = (this.closingTabsEnum != null) ? this.closingTabsEnum.OTHER : Tabbrowser.closingTabsEnum.OTHER;
          Tabbrowser.closingTabsEnum.OTHER
          if (!skipWarnAboutClosingTabs &&
            !this.warnAboutClosingTabs(
              tabsToRemove.length,
              toPass
            )
          ) {
            return;
          }
          return this.removeTabs(tabsToRemove, aParams);
        } catch (error) {
          console.error(error);
          return nativeTreeTabs.originalRemoveAllTabsBut.apply(this, arguments);
        }
      };

      //add collapsed tree preview popup
      let popup = document.createXULElement("panel");
      popup.id = "preview-collapsed-tree";
      popup.setAttribute('type', 'arrow');
      popup.setAttribute('noautofocus', 'true');
      popup.setAttribute('norolluponanchor', 'true');
      popup.setAttribute('role', 'menu');

      popup.setAttribute("class", "animatable-menupopup toolbar-menupopup");

      let menuMainDiv = document.createElement('div');
      menuMainDiv.setAttribute("class", "popup-main-panel");
      menuMainDiv.style.display = "flex";
      menuMainDiv.style.flexFlow = "column";

      popup.appendChild(menuMainDiv);

      let mainPopupSet = document.getElementById('mainPopupSet');
      mainPopupSet.appendChild(popup);
      this.domElements.push(popup);

      gBrowser.tabContainer.ensureTabPreviewPanelLoaded();
      this.originalPreviewPanelActivate = gBrowser.tabContainer.previewPanel.activate;

      gBrowser.tabContainer.previewPanel.activate = async function(tabOrGroup) {
        try {
          if (isTab(tabOrGroup)) {
            if (tabOrGroup.hasAttribute("twisted-root") || tabOrGroup.hasAttribute("nestTab")) {
              function noteHover() {
                tabOrGroup.removeEventListener("TabNoteIconHoverStart", noteHover);
                gBrowser.tabContainer.previewPanel.deactivate(null, {
                  force: true
                });
                popup.hidePopup();
              }
              tabOrGroup.addEventListener("TabNoteIconHoverStart", noteHover);
              let popup = document.getElementById("preview-collapsed-tree");
              popup.hidePopup();
              let menuMainDiv = popup.querySelector(".popup-main-panel");
              while (menuMainDiv.childNodes.length > 0) {
                menuMainDiv.removeChild(menuMainDiv.lastChild);
              }
              if (tabOrGroup.hasAttribute("twisted-root")) {
                let nextTab = (tabOrGroup.splitview) ? getNextTab(tabOrGroup.splitview) : getNextTab(tabOrGroup);
                let rootDepth = getTreeDepth(tabOrGroup);
                while (nextTab && getTreeDepth(nextTab) > rootDepth) {
                  if (!nextTab.hasAttribute("nestTab")) {
                    let item = document.createXULElement("toolbarbutton");
                    let image = nextTab.querySelector(".tab-icon-image");
                    if (image) {
                      image = image.src;
                    }
                    let itemTab = nextTab;
                    item.setAttribute("image", image);
                    item.setAttribute("label", nextTab.label);
                    item.setAttribute("class", "tab-preview-item subviewbutton subviewbutton-iconic group-preview-button");
                    item.addEventListener("click", (aEvent) => {
                      if (window.gBrowser.tabs.includes(itemTab))
                        window.gBrowser.selectedTab = itemTab;
                    });
                    menuMainDiv.appendChild(item);
                  }
                  nextTab = getNextTab(nextTab);
                }
                if (tabOrGroup.splitview)
                  popup.openPopup(tabOrGroup,
                    SidebarController._positionStart ? "topright topleft" : "topleft topright", 0, 3, false, false);
                else
                  popup.openPopup(tabOrGroup,
                    SidebarController._positionStart ? "topright topleft" : "topleft topright", 0, 3, false, false);

                function hidePreviewPopup() {
                  tabOrGroup.removeEventListener("TabNoteIconHoverStart", noteHover);
                  popup.hidePopup();
                }

                function addHideOnMouseOut() {
                  popup.removeEventListener("mouseover", addHideOnMouseOut);
                  popup.addEventListener("mouseleave", hidePreviewPopup);
                }

                function mousoverElement(aEvent) {
                  let t = aEvent.target;
                  let popupTarget = getClosest(t, "panel");
                  let tab = getClosest(t, "tab");
                  let splitter = getClosest(t, "splitter");
                  if (popupTarget != popup && tab != tabOrGroup && splitter == null) {
                    hidePreviewPopup();
                  }
                }
                window.addEventListener("mouseover", mousoverElement);
                window.addEventListener("TabSelect", hidePreviewPopup);
                popup.addEventListener("mouseover", addHideOnMouseOut);
                popup.addEventListener("popuphiding", function(aEvent) {
                  window.removeEventListener("mouseover", mousoverElement);
                  window.removeEventListener("TabSelect", hidePreviewPopup);
                  popup.removeEventListener("mouseover", addHideOnMouseOut);
                  popup.removeEventListener("mouseleave", hidePreviewPopup);
                });
              }
              return;
            }
            //bugfix of og firefox (tries to show preview with documentHeight:0 )
            //useful for nest tabs that are empty
            if (tabOrGroup.linkedBrowser && tabOrGroup.linkedBrowser.browsingContext && tabOrGroup.linkedBrowser.browsingContext.currentWindowGlobal) {
              let actor = tabOrGroup.linkedBrowser.browsingContext.currentWindowGlobal.getActor("Thumbnails");
              if (actor) {
                let contentInfo = actor.sendQuery(
                  "Browser:Thumbnail:ContentInfo"
                );
                if (contentInfo && contentInfo.documentHeight == 0) {
                  return;
                }
              }
            }
          }
          popup.hidePopup();
          return nativeTreeTabs.originalPreviewPanelActivate.apply(this, arguments);
        } catch (error) {
          console.error(error);
          return nativeTreeTabs.originalPreviewPanelActivate.apply(this, arguments);
        }
      }
      gBrowser.tabContainer.ensureTabPreviewPanelLoaded();
      this.originalPreviewPanelDeactivate = gBrowser.tabContainer.previewPanel.deactivate;
      gBrowser.tabContainer.previewPanel.deactivate = function(tabOrGroup) {
        try {
          // popup.hidePopup();
          // Services.focus.activeWindow;
          return nativeTreeTabs.originalPreviewPanelDeactivate.apply(this, arguments);
        } catch (error) {
          console.error(error);
          return nativeTreeTabs.originalPreviewPanelDeactivate.apply(this, arguments);
        }
      }

      // Going back, when there is no page to go back
      this.originalGoBack = gBrowser.goBack;
      gBrowser.goBack = function(requireUserInteraction) {
        try {

          if (nativeTreeTabs.goBackBehavior.value != 0 &&
            nativeTreeTabs.goBackBehavior.timer == 1 &&
            this.selectedBrowser?.webNavigation?.canGoBack === false &&
            gBrowser.tabs.length > 1) {
            // Tab doesn't have a previous location to go back to
            nativeTreeTabs.goBackBehavior.timer = 0;
            setTimeout(() => {
              nativeTreeTabs.goBackBehavior.timer = 1;
            }, 400);
            let tabToClose = this.selectedTab;
            if (nativeTreeTabs.goBackBehavior.value === 2) {
              //select previous active tab
              nativeTreeTabs.flipActive();
            }
            // Close the tab
            if (!tabToClose.pinned) {
              let animate, suppressWarnAboutClosingWindow;
              gBrowser.removeTab(tabToClose, animate = false, suppressWarnAboutClosingWindow = false);
            }
            return;
          }
          nativeTreeTabs.goBackBehavior.timer = 0;
          setTimeout(() => {
            nativeTreeTabs.goBackBehavior.timer = 1;
          }, 400);
          return nativeTreeTabs.originalGoBack.apply(this, arguments)
        } catch (error) {
          console.error(error);
          return nativeTreeTabs.originalGoBack.apply(this, arguments);
        }
      };

      const box = document.getElementById("tabbrowser-arrowscrollbox");
      if (box) {
        // Ensure tabs are always visible with extra space from the bottom
        this.originalTabBoxEnsureElementIsVisible = box.ensureElementIsVisible.bind(box);
        box.ensureElementIsVisible = function(element, aInstant) {
          let toReturn = nativeTreeTabs.originalTabBoxEnsureElementIsVisible(element, aInstant);
          try {
            // Firefox schedules scrollIntoView on the next rAF, run after that
            requestAnimationFrame(() => {
              requestAnimationFrame(() => {
                if (!element || element.pinned || element.hasAttribute?.("tabPanel-hidden")) {
                  return toReturn;
                }
                const scroller = this.scrollbox || this;
                if (!scroller || scroller.scrollHeight <= scroller.clientHeight) {
                  return toReturn;
                }
                const tabRect = element.getBoundingClientRect();
                const boxRect = scroller.getBoundingClientRect();
                if (tabRect.bottom > boxRect.bottom - 150) {
                  scroller.scrollTop += tabRect.bottom - boxRect.bottom + 150;
                }
              });
            });
            return toReturn;
          } catch (error) {
            console.error(error);
            return toReturn;
          }
        };
      }

      // Don't allow selecting Nest Tabs
      // Allow dragging without selecting tabs
      const gBrowserTabContainerProto = Object.getPrototypeOf(gBrowser.tabContainer);
      const gBrowserTabContainerProtoProto = Object.getPrototypeOf(gBrowserTabContainerProto);
      const selectedTabOriginalDesc = Object.getOwnPropertyDescriptor(gBrowserTabContainerProtoProto, "selectedItem");

      if (!selectedTabOriginalDesc) {
        console.error("selectedItem is not a setter on gBrowser.tabContainer");
      } else {
        const selectedTabOriginalGet = selectedTabOriginalDesc.get;
        const selectedTabOriginalSet = selectedTabOriginalDesc.set;
        Object.defineProperty(gBrowser.tabContainer, "selectedItem", {
          configurable: true,
          enumerable: true,
          get() {
            return selectedTabOriginalGet.call(this);
          },
          set(val) {
            if (isTab(val) && (val._unselectable || val.hasAttribute("nestTab")) && gBrowser.tabs.length > 1 && nativeTreeTabs._initialized) {
              return;
            }
            return selectedTabOriginalSet.call(this, val);
          }
        });
      }

    },

    addTabGroupCreateListeners: function() {
      //renames group to last right clicked tab label, on creation
      let groupPopup = document.getElementById("tab-group-editor").querySelector(["panel"]);
      if (groupPopup) {
        groupPopup.addEventListener("popupshowing", function(aEvent) {
          let panel = aEvent.target;
          let input = panel.querySelector("#tab-group-name");
          if (input && input.value === "") {
            if (TabContextMenu.contextTab) {
              let newTitle;
              if (TabContextMenu.contextTab.hasAttribute("nestTab")) {
                newTitle = TabContextMenu.contextTab.querySelector("[nestLabel]").textContent;
              } else {
                newTitle = TabContextMenu.contextTab.label;
              }
              input.value = newTitle;
              if (TabContextMenu.contextTab.group) {
                TabContextMenu.contextTab.group.label = newTitle;
              }
            }
          }
        }, true);
      }
    },

    filterGroups: function(tabs) {
      //Extract groups from the array
      // remove the individual tabs
      // and add the group element
      // if the whole group is set to move
      let checkedGroups = new Set();
      let addedGroups = new Set();

      let result = [];
      let includesAll = (array, target) => target.every(v => array.includes(v));

      function splitviewsToTabs(tabsArray) {
        let newArray = [];
        tabsArray.forEach(function(t) {
          if (t.splitViewId) {
            newArray.push(...t.tabs);
          } else
            newArray.push(t);
        });
        return newArray;
      }
      for (const aTab of tabs) {
        let skip = false;
        if (aTab.group) {
          if (!addedGroups.has(aTab.group.id)) {
            if (!checkedGroups.has(aTab.group.id) && includesAll(splitviewsToTabs(tabs), aTab.group.tabs)) {
              result.push(aTab.group);
              addedGroups.add(aTab.group.id);
              skip = true;
            } else {
              checkedGroups.add(aTab.group.id);
            }
          } else {
            skip = true;
          }
        }
        if (skip === false) {
          result.push(aTab);
        }
      }
      return result;
    },

    moveTabsToStart: function(tabs, position, makeSureNoGroup = true) {
      gBrowser.moveTabsToStart(this.filterGroups(tabs));
    },

    moveTabsAfter: function(tabs, position, makeSureNoGroup = true) {
      if (position.splitview) {
        position = position.splitview;
      }
      if (makeSureNoGroup && position.group) {
        position = position.group;
      }
      gBrowser.moveTabsAfter(this.filterGroups(tabs), position);
    },

    moveTabsBefore: function(tabs, position, makeSureNoGroup = true) {
      if (position.splitview) {
        position = position.splitview;
      }
      if (makeSureNoGroup && position.group) {
        position = position.group;
      }
      gBrowser.moveTabsBefore(this.filterGroups(tabs), position);
    },

    moveTabBefore: function(tab, position, makeSureNoGroup = true) {
      //Move tab but not inside group
      if (position.splitview) {
        position = position.splitview;
      }
      if (makeSureNoGroup && position.group) {
        position = position.group;
      }
      gBrowser.moveTabBefore(tab, position);
    },

    moveTabAfter: function(tab, position, makeSureNoGroup = true) {
      //Move tab but not inside group
      if (position.splitview) {
        position = position.splitview;
      }
      if (makeSureNoGroup && position.group) {
        position = position.group;
      }
      gBrowser.moveTabAfter(tab, position);
    },

    afterTabsForPanelMove: function(tabs, panel, group = false) {
      tabs.forEach(function(cTab) {
        if (cTab.splitViewId != null) {
          cTab.tabs.forEach((splittab) => setPanel(splittab, panel, window));
        } else {
          setPanel(cTab, panel, window);
        }
        if (cTab.hasAttribute("new-tree-depth")) {
          let newParent = cTab.getAttribute("new-tree-parent");
          if (newParent != null) {
            let parentTab = tabs.find(x => x.getAttribute("tree-id") === newParent);
            setOpener(cTab, parentTab);
            cTab.removeAttribute("new-tree-parent");
          }
          setTreeDepth(cTab, cTab.getAttribute("new-tree-depth"));
          cTab.removeAttribute("new-tree-depth");
        } else if (!group && !cTab.hasAttribute("hidden-child")) {
          if (cTab.hasAttribute("nestMove")) {
            cTab.removeAttribute("nestMove");
          } else {
            setTreeDepth(cTab, 0);
            removeOpener(cTab);
          }
        }
        // if (!group && cTab.hasAttribute("twisted-root")) {
        //   let twistedDepth = getTreeDepth(cTab);
        //   let nextTab = getNextTab(cTab);
        //   let depthFix = getTreeDepth(nextTab);
        //   while (nextTab) {
        //     //Add hidden children
        //     if (nextTab.hasAttribute("hidden-child")) {
        //       let newDepth = twistedDepth + 1 + depthFix - getTreeDepth(nextTab);
        //       setTreeDepth(nextTab, newDepth);
        //     } else {
        //       break;
        //     }
        //     nextTab = getNextTab(nextTab);
        //   }
        // }
        removeSkipNextMoveCheck(cTab);
      }, this);
    },

    prepareTabsForPanelMove: function(tabs, group = false) {

      let splitViewsFound = [];
      for (let i = tabs.length - 1; i >= 0; i--) {
        if (tabs[i].globalPinned) {
          // remove Global statuts
          // unGlobalPinTab(cTab);
          //remove it from the arry
          tabs.splice(i, 1);
        }
      }
      tabs.forEach(function(cTab, index) {
        //replaces split view childnodes with their splitview itself
        // check if the splice rmv the wrong index (not updated for rmvs)
        if (cTab.splitview) {
          if (!splitViewsFound.includes(cTab.splitview)) {
            tabs.splice(index, 1, cTab.splitview);
            splitViewsFound.push(cTab.splitview);
          } else {
            tabs.splice(index, 1);
          }
        }
      });
      let newArray = tabs.slice();
      tabs.forEach(function(cTab, index) {
        let previousTab = getPreviousTab(cTab);
        if (previousTab && previousTab.hasAttribute("nestTab")) {
          if (!tabs.includes(previousTab)) {
            //search if whole nest moves
            let dontInclude = false;
            let nestDirect = cTab;
            let nestDepth = getTreeDepth(nestDirect);
            while (isTab(nestDirect)) {
              let nestDirectDepth = getTreeDepth(nestDirect);
              if (nestDirectDepth && nestDirectDepth <= nestDepth) {
                break;
              }
              if (nestDirectDepth == nestDepth + 1 && !tabs.includes(nestDirect)) {
                dontInclude = true;
                break;
              }
              nestDirect = getNextTab(nestDirect);
            }
            if (dontInclude == false) {
              //add whole nest tab
              skipNextMoveCheck(previousTab);
              newArray.splice(index + (newArray.length - tabs.length), 0, previousTab);
            }
          }
        }
      });

      tabs = newArray.slice();
      tabs.forEach(function(cTab, index) {
        if (cTab.hasAttribute("nestTab")) {
          let cTabtreeDepth = getTreeDepth(cTab);
          let nextTab = getNextTab(cTab);
          let plusIndex = 0;
          while (nextTab) {
            //Add hidden children
            if (getTreeDepth(nextTab) > cTabtreeDepth) {
              if (!tabs.includes(nextTab)) {
                newArray.splice(index + plusIndex + 1 + (newArray.length - tabs.length), 0, nextTab);
                nextTab.setAttribute("nestMove", "true");
                skipNextMoveCheck(nextTab);
              }
            } else {
              break;
            }
            plusIndex++;
            nextTab = getNextTab(nextTab);
          }
        }
      });

      tabs = newArray.slice();
      tabs.forEach(function(cTab, index) {
        if (cTab.hasAttribute("twisted-root") || (cTab.splitViewId && cTab.tabs[0].hasAttribute("twisted-root"))) {
          let cTabtreeDepth = getTreeDepth(cTab);
          let nextTab = getNextTab(cTab);
          while (nextTab) {
            //Add hidden children
            if (nextTab.hasAttribute("hidden-child")) {
              if (!tabs.includes(nextTab)) {
                newArray.splice(index + 1 + (newArray.length - tabs.length), 0, nextTab);
                skipNextMoveCheck(nextTab);
              }
            } else {
              break;
            }
            nextTab = getNextTab(nextTab);
          }
        }
        if (!group) {
          let root = getRootTab(cTab);
          while (isTab(root)) {
            if (tabs.includes(root) || (root.splitview && tabs.includes(root.splitview))) {
              if (root.splitview) {
                root = root.splitview;
              }
              let rootlDepth = (root.hasAttribute("new-tree-depth")) ? root.getAttribute("new-tree-depth") : 0;
              cTab.setAttribute("new-tree-depth", parseInt(rootlDepth, 10) + 1);
              cTab.setAttribute("new-tree-parent", root.getAttribute("tree-id"));
              break;
            }
            root = getRootTab(root);
          }
          skipNextMoveCheck(cTab);
        }
      }, this);

      if (!group) {
        tabs.slice().reverse().forEach(function(cTab, index) {
          if (!cTab.hasAttribute("twisted-root") && !cTab.hasAttribute("hidden-child") && !cTab.hasAttribute("nestTab") && !cTab.hasAttribute("nestMove")) {
            if (cTab.splitViewId) {
              cTab.tabs.forEach(function(sTab) {
                this.tabLeaveStrip(sTab);
              }, this);
            }
            this.tabLeaveStrip(cTab);
          }
        }, this);
      }
      return newArray;
    },

    switchPanelOnScroll: function(aEvent) {
      if (aEvent.target.closest("#NTT-header").querySelector("#tab-panels-name") == null) {
        // panel rename is active
        return;
      }
      aEvent.preventDefault();
      aEvent.stopImmediatePropagation();
      //change selected Panel on scroll
      let aDir = (aEvent.deltaY > 0) ? 1 : -1;
      let nextPanelId
      let nextPanelIndex;
      let startTabPanelIndex = nativeTreeTabs.tabPanels.indexOf(nativeTreeTabs.selectedPanel);
      nativeTreeTabs.cycleTabPanels(aDir);
    },

    addDefaultPanel: function() {
      let label = getPref("treeTabs.defaultPanelName");
      if (label == null)
        label = "Default Panel";
      let panel0 = {
        "id": "0",
        "count": 0,
        "label": label,
        "selectedTab": null,
        "previousSelectedTab": []
      };
      this.tabPanels.push(panel0);
      this.selectedPanel = panel0;
      return panel0;
    },

    setTabCustomColorTemporary: function(aTab, color, target = "background") {
      try {
        aTab.setAttribute("customColorPreview", "");
        if (target === "text") {
          aTab.setAttribute("customTextColor", "");
          aTab.style.setProperty("--custom-text-color", color);
        } else {
          aTab.setAttribute("customColor", "");
          aTab.style.setProperty("--custom-background-color", color);
        }
      } catch (error) {
        console.error(error);
      }
    },

    setTabCustomColor: function(aTab, color, target = "background", close = true) {
      try {
        if (close) {
          aTab.removeAttribute("customColorPreview");
        }
        if (target === "text") {
          aTab.setAttribute("customTextColor", "");
          setCustomTabValue(aTab, "customTextColor", color);
          aTab.style.setProperty("--custom-text-color", color);
        } else {
          aTab.setAttribute("customColor", "");
          setCustomTabValue(aTab, "customColor", color);
          aTab.style.setProperty("--custom-background-color", color);
        }
      } catch (error) {
        console.error(error);
      }
    },

    removeTabCustomColorPreview: function(aTab) {
      aTab.removeAttribute("customColorPreview");
      const hasBg = !!getCustomTabValue(aTab, "customColor");
      const hasText = !!getCustomTabValue(aTab, "customTextColor");
      if (!hasBg) {
        aTab.style.removeProperty("--custom-background-color");
      } else {
        aTab.style.setProperty("--custom-background-color", getCustomTabValue(aTab, "customColor"));
      }
      if (!hasText) {
        aTab.style.removeProperty("--custom-text-color");
      } else {
        aTab.style.setProperty("--custom-text-color", getCustomTabValue(aTab, "customTextColor"));
      }
      if (!hasBg && !hasText) {
        aTab.removeAttribute("customColor");
      }
    },

    removeTabCustomColor: function(aTab, target = "both") {
      if (target === "background" || target === "both") {
        aTab.removeAttribute("customColor");
        deleteCustomTabValue(aTab, "customColor");
        aTab.style.removeProperty("--custom-background-color");
      }
      if (target === "text" || target === "both") {
        aTab.removeAttribute("customTextColor");
        deleteCustomTabValue(aTab, "customTextColor");
        aTab.style.removeProperty("--custom-text-color");
      }
    },

    setTabCustomIcon: function(aTab, icon) {
      try {
        let iconParts = icon.split(",");
        let iconContent, iconColor;
        if (iconParts.length == 2) {
          iconContent = iconParts[0];
          iconColor = iconParts[1];
        } else return;
        setCustomTabValue(aTab, "customIcon", icon);
        // if (iconContent == "folder") {
        //   aTab.removeAttribute("customIcon");
        //   return;
        // }
        aTab.setAttribute("customIcon", "");
        let tabIconImage = aTab.querySelector(".tab-icon-image");
        if (!tabIconImage) return;

        tabIconImage.style.setProperty("content", `url("chrome://browser/content/profiles/assets/48_${iconContent}.svg")`);
        tabIconImage.style.setProperty("stroke", iconColor);
      } catch (error) {
        console.error(error);
      }
    },

    removeTabCustomIcon: function(aTab) {
      deleteCustomTabValue(aTab, "customIcon");
      aTab.removeAttribute("customIcon");
      let tabIconImage = aTab.querySelector(".tab-icon-image");
      if (!tabIconImage) return;
      tabIconImage.style.removeProperty("content");
      tabIconImage.style.removeProperty("stroke");
    },

    autoColorizeTabByDomain: function(aTab, domain = null) {
      if (domain == null) {
        domain = (aTab._currentDomain != null) ? aTab._currentDomain : aTab.getAttribute("domain");
        if (domain == null) {
          domain = setDomainAttr(aTab);
        }
      }
      if (domain == null || domain == "") {
        return;
      }

      // (bugzilla.mozilla.org => mozilla.org)
      const match = domain.match(
        /([a-z0-9-]+\.[a-z]{2,})(?:\/|$)/i
      );

      domain = match ? match[1].toLowerCase() : domain;

      // catch from the end to include subdomains
      let operator = "$=";

      if (domain.startsWith("about:")) {
        // group about pages
        domain = "about:";
        operator = "^="
      }

      // if a rule for the domain exists no need to add it again
      if (!_colorizedDomains.includes(domain)) {
        // Get a number from the domain hash in the range of the colors array length.
        // The color with this index will be used (with a fair use check). 
        // Try to get a constant hue per domain no matter
        // the length of the array.
        // Change the seed to get a different mapping

        const index = hashCode(domain, this.generatedColors.length, this.colorGenSeed.value);

        if (this.generatedColorsUsed >= this.generatedColors.length) {
          this.generatedColorsReuses++;
          this.generatedColorsUsed = 0;
        }

        const extraUses = 1;
        const bgColorNumber = getClosestLessUsedAtIndex(this.generatedColors, index, this.generatedColorsReuses + extraUses)

        function getClosestLessUsedAtIndex(array, targetIndex, lessThan) {
          // Try to avoid reusing the same colors
          // get a closer less used one,
          // array is pre-sorted based on hue
          const n = array.length;
          if (n === 0) return -1;
          // Check target itself
          if (array[targetIndex].used < lessThan) return targetIndex;
          // Search outward with wrap-around
          for (let d = 1; d < n; d++) {
            const left = (targetIndex - d + n) % n;
            const right = (targetIndex + d) % n;

            if (array[left].used < lessThan) return left;
            if (array[right].used < lessThan) return right;
          }
          return -1;
        }

        if (bgColorNumber < 0 || bgColorNumber > this.generatedColors.length) {
          // shouldn't happen
          console.error("Out of bounds");
          return;
        }

        this.generatedColors[bgColorNumber].used++;
        this.generatedColorsLight[bgColorNumber].used++;
        if (this.generatedColors[bgColorNumber].used >= this.generatedColorsReuses + extraUses) {
          this.generatedColorsUsed++;
        }

        addRulesForDomain(domain, operator, this.generatedColors[bgColorNumber].color, this.generatedColorsLight[bgColorNumber].color);
      }

      function hashCode(str, N, seed = 0) {
        // get a number in the 0-360 range
        // then map it to an index to the array
        // which must be sorted based on hue
        let result = Math.min(Math.floor((cyrb53(str, seed) % 360) / (360 / N)), N - 1);
        return result;
      }

      function addRulesForDomain(domain, operator, bgColorDark, bgColorLight) {
        let styleSvc = Cc["@mozilla.org/content/style-sheet-service;1"].getService(Ci.nsIStyleSheetService);
        // Auto-generate CSS stylesheet
        let css = "#vertical-tabs {\n";
        let bgRule = `--tree-auto-domain-color: light-dark(${bgColorLight},${bgColorDark});`;
        css += `  tab[domain${operator}"${domain}"] { ${bgRule} }\n`;
        css += "}\n";
        let uri = Services.io.newURI("data:text/css;charset=UTF=8," + encodeURIComponent(css), null, null);
        // load stylesheet
        styleSvc.loadAndRegisterSheet(uri, Ci.nsIStyleSheetService.USER_SHEET);
        // save for future unload
        if (window.nativeTreeTabs.domainAutoColorStyles == null) {
          window.nativeTreeTabs.domainAutoColorStyles = [];
        }
        window.nativeTreeTabs.domainAutoColorStyles.push([uri, Ci.nsIStyleSheetService.USER_SHEET]);
        _colorizedDomains.push(domain);
      }
    },

    generateColorsForAutoColorize: function() {
      // Generates colors for auto domain coloring
      // oklch color wheel is used to have a uniform lightness
      // for each hue degree step 2 light&dark colors sets are generated
      // one with high saturation and one with low
      // tuning the variables the generation can have a little "randomness"
      // this will lead to different colors generated per session
      // (low by default)
      // when a color is generated it won't be used if a similar color
      // exists in the user custom set rules

      let params;
      let customSetColors = [];

      this.generatedColorsReuses = 1;
      this.generatedColorsUsed = 0;

      loadCustomDomainRulesToArray(customSetColors);

      try {
        params = JSON.parse(this.colorGenParameters.value);
      } catch (error) {
        console.error(error);
        return;
      }

      this.generatedColors = [];
      this.generatedColorsLight = [];

      let added = generateRandomColors(this.generatedColors, this.generatedColorsLight, customSetColors, params);

      // check if the minimum number of distinct 
      // colors to generate is reached
      let minumNumberOfColors = params.minimumDistinctColors;
      let repeatsPerStep = (
          params.lightSalt == 0 &&
          params.saturationLowMax == 0 &&
          params.saturationHighStart == params.saturationHighMax) ?
        1 : params.minimumDistinctColorsTriesPerStep;

      while (params.step > 9 && (added < minumNumberOfColors)) {
        let repeats = 0;
        while (added < minumNumberOfColors && repeats < repeatsPerStep) {
          repeats += 1;
          this.generatedColors = [];
          this.generatedColorsLight = [];
          added = generateRandomColors(this.generatedColors, this.generatedColorsLight, customSetColors, params);
        }
        if (repeats >= repeatsPerStep) {
          params.step = params.step - 3;
        }
      }

      sortAndUpdateColorArray(this.generatedColors);
      sortAndUpdateColorArray(this.generatedColorsLight);

      function addGenColor(arrayDark, arrayLight, customColorsArray, color1, color2) {
        for (let i = 0; i < customColorsArray.length; i++) {
          if (colorSimilarity(customColorsArray[i], color1) >= params.allowedSimilarityWithCustomSetColors || colorSimilarity(customColorsArray[i], color2) >= params.allowedSimilarityWithCustomSetColors) {
            // color too close to custom set one => don't add it
            return 0;
          }
        }
        arrayDark.push({
          color: color1
        });
        arrayLight.push({
          color: color2
        });
        return 1;
      }

      function generateRandomColors(arrayDark, arrayLight, customColorsArray, params) {

        const limit = 360 - params.step + 1;
        let totalAdds = 0;

        for (let hueDeg = 0; hueDeg < limit; hueDeg += params.step) {
          // try to normalize brightness (poor man Oklab)
          const y = 0.143374 * Math.sin(0.0188233 * hueDeg + 2.23863) + 0.862944;
          const saturationLow = randomInRange(params.saturationLow, params.saturationLowMax);
          const saturationHigh = randomInRange(params.saturationHighStart, params.saturationHighMax);
          const darkModeBrightness = Math.min(100, (params.darkModeBrightness + params.lightSalt) * y);
          const lightModeBrightness = Math.min(100, (params.lightModeBrightness + params.lightSalt) * y);

          // dark + light high sat
          let add1 = addGenColor(arrayDark, arrayLight, customColorsArray, {
            h: hueDeg,
            s: saturationHigh,
            l: darkModeBrightness,
          }, {
            h: hueDeg,
            s: saturationHigh,
            l: lightModeBrightness,
          });
          // dark + light low sat
          let add2 = addGenColor(arrayDark, arrayLight, customColorsArray, {
            h: hueDeg,
            s: saturationLow,
            l: darkModeBrightness,
          }, {
            h: hueDeg,
            s: saturationLow,
            l: lightModeBrightness,
          });
          totalAdds += add1 + add2;
        }
        return totalAdds;
      }

      function sortAndUpdateColorArray(array) {
        array.sort((a, b) => (a.color.h + a.color.s / 100) - (b.color.h + b.color.s / 100));
        for (let i = 0; i < array.length; i++) {
          array[i] = {
            color: hslToHex(array[i].color.h, array[i].color.s, array[i].color.l),
            used: 0
          }
        }
      }

      function loadCustomDomainRulesToArray(arrayTo) {
        // load custom user domain color rules
        // to avoid using the same colors
        let rulesStr = getPref("treeTabs.style.domainColorRules", "[]");
        let rules = [];
        try {
          rules = JSON.parse(rulesStr);
        } catch (error) {
          console.error(error)
        }
        if (rules == null || rules.length === 0) {
          //no custom user rules
          return;
        } else {
          rules.forEach(rule => {
            if (rule.bgColorDisabled) {
              let ruleColor = rule.bgColor;
              let color = parseColor(ruleColor);
              arrayTo.push(color);
              // let colorInt = getColorInt(color);
              // mapTo.set(colorInt, color);
            }
          });
        }
      }
    },

    setPanelIcon: function(panel, icon) {
      try {
        let tabs = this.getTabPanelTabs(panel);
        tabs.forEach((t) => {
          setCustomTabValue(t, "panel-icon", icon);
          // run if/after tab initialized 
          // setupDynamicWatcher(t, '_nttInitialized', setCustomTabValue, [t, "panel-icon", icon]);
        }, this);
        icon = icon.split(",");
        if (icon.length == 2) {
          panel.icon = icon[0];
          panel.iconColor = icon[1];
        }
        if (panel === this.selectedPanel)
          this.updatePanelHeaderIcon(panel);
      } catch (error) {
        console.error(error);
      }
    },

    removePanelIcon: function(panel) {
      let tabs = this.getTabPanelTabs(panel);
      tabs.forEach((t) => {
        deleteCustomTabValue(t, "panel-icon");
      });
      panel.icon = null;
      panel.iconColor = null;
      if (panel === this.selectedPanel)
        this.updatePanelHeaderIcon(panel);
    },

    updatePanelHeaderIcon: function(panel, forced = false) {
      let panelsButton = window.document.getElementById("tab-panels-button");
      if (panelsButton == null) return;
      let panelsButtonImg = panelsButton.querySelector("img");
      if (panelsButtonImg == null) return;
      if (panel.icon != null) {
        panelsButton.setAttribute("nonDefaultIcon", "");
        panelsButtonImg.style.setProperty("content", `url("chrome://browser/content/profiles/assets/48_${panel.icon}.svg")`);
        panelsButtonImg.style.setProperty("stroke", panel.iconColor);
      } else {
        panelsButton.removeAttribute("nonDefaultIcon", "");
        panelsButtonImg.style = "";
      }
    },

    movePanelObject: function(index1, swapIndex, id1, id2, first, where) {
      // Moves Panel with id1 before/after the panel with id2
      // in array, list and context menu
      let panelsLength = this.tabPanels.length;
      if (index1 < 0 || swapIndex < 0 || swapIndex >= panelsLength || index1 >= panelsLength) {
        console.error("Tried to move out of bounds", index1, swapIndex, panelsLength);
        return;
      }
      moveItemInTheArray(this.tabPanels, index1, swapIndex);
      let menupopup = document.getElementById('tab-panels-menupopup-view');
      //Put it in the right position
      if (menupopup) {
        let panelItemInmenu = menupopup.querySelector('[panel-id="' + id1 + '"]');
        let prevPanelItemInmenu = (first) ? menupopup.firstChild : menupopup.querySelector('[panel-id="' + id2 + '"]');
        if (prevPanelItemInmenu && panelItemInmenu) {
          panelItemInmenu.parentNode.insertBefore(panelItemInmenu, prevPanelItemInmenu);
          if (where == "after") {
            prevPanelItemInmenu.after(panelItemInmenu);
          } else {
            panelItemInmenu.parentNode.insertBefore(panelItemInmenu, prevPanelItemInmenu);
          }
        }
      }
      let tabContextMenupopup = document.getElementById("tab-context-panel-actions");
      let contextItem = tabContextMenupopup.querySelector('#moveTo-panel-' + id1);
      let prevItemContext = (first) ? tabContextMenupopup.firstChild : tabContextMenupopup.querySelector('#moveTo-panel-' + id2);
      if (tabContextMenupopup && contextItem && prevItemContext) {
        if (where == "after") {
          prevItemContext.after(contextItem);
        } else {
          contextItem.parentNode.insertBefore(contextItem, prevItemContext);
        }
      }
    },

    movePanelObjectBeforeAnother: function(index1, index2, id1, id2, first = false) {
      let swapIndex;
      if (first || index2 == 0) {
        swapIndex = 0
      } else if (index1 == index2) {
        return;
      } else if (index1 < index2) {
        swapIndex = index2 - 1;
      } else {
        swapIndex = index2;
      }
      this.movePanelObject(index1, swapIndex, id1, id2, first, "before");
    },

    movePanelObjectAfterAnother: function(index1, index2, id1, id2, first = false) {
      let swapIndex;
      if (first) {
        swapIndex = 0
      } else if (index1 == index2) {
        return;
      } else if (index1 < index2) {
        swapIndex = index2;
      } else {
        swapIndex = index2 + 1;
      }

      this.movePanelObject(index1, swapIndex, id1, id2, first, "after");
    },

    removePanel: function(panel, aTab) {
      if (panel == null) {
        return;
      }
      //Remove it from Panel array
      let removedPanelIndex = this.tabPanels.indexOf(panel);
      if (removedPanelIndex != -1) {
        this.tabPanels.splice(removedPanelIndex, 1);
      }
      if (panel.id != null) {
        // Remove it from menus
        removePanelFromMenu(panel.id.toString());
      }
      if (this.selectedPanel != null && this.selectedPanel === panel) {
        // WONT EVER BE TRUE => will already switch Panel on tab remove
        // Panel is the active one
        let toShow = null;
        if (this.previousSelectedPanel != null && this.tabPanels.includes(this.previousSelectedPanel)) {
          // focus previous active Panel (if existing)
          toShow = this.previousSelectedPanel;
        } else if (this.tabPanels.length > 0) {
          // focus previous in array or first one
          let possibleIndex = removedPanelIndex - 1;
          // (only no-negative check is actually necessary)
          possibleIndex = (possibleIndex >= 0 && possibleIndex < this.tabPanels.length) ? possibleIndex : 0;
          toShow = this.tabPanels[possibleIndex];
        }
        if (toShow != null) {
          if (aTab != null) {
            aTab.owner = null;
          }
          this.tabPanelShow(toShow);
        } else {
          //no Panels exist
          this.selectedPanel = null;
        }
      }
    },

    makeSureSelectedPanelExists: function() {
      if (this.selectedPanel != null && !this.tabPanels.includes(this.selectedPanel)) {
        this.removePanel(this.selectedPanel);
        console.error("Selected Panel not found:", new Error().stack);
        if (this.tabPanels.lenght != 0 && gBrowser.selectedTab && gBrowser.selectedTab.hasAttribute("panel-id")) {
          let selectedTabTabPanelId = gBrowser.selectedTab.getAttribute("panel-id");
          let newSelected = this.tabPanels.find(x => x.id.toString() === id);
          if (newSelected) {
            this.tabPanelShow(newSelected, false);
          }
        }
      }
    },

    tabPanelOpen: function(tabs = null, label = null, id = null, forceShow = false, index = null, group = false) {
      let show = true;
      if (tabs != null && !tabs.includes(window.gBrowser.selectedTab) && !forceShow) {
        show = false;
      }
      let newPanelId;
      if (id != null) {
        id = id.toString();
        let panelExist = this.tabPanels.find(x => x.id.toString() === id);
        if (panelExist != null) {
          if (!findPanelInMenu(panelExist)) {
            let checkIt;
            addNewPanelInMenu(panelExist, checkIt = false);
          }
          return panelExist;
        }
        newPanelId = id;
      } else {
        newPanelId = getNextAvailableId(this.tabPanels);
      }
      // //Hide other tabs
      // if (show) {
      //   gBrowser.tabs.forEach(function(aTab) {
      //     hideTab(aTab);
      //   }, this);
      // }

      let checkPanel = (id != null) ? false : true;

      if (this.tabPanels.length == 1) {
        if (!findPanelInMenu(this.tabPanels[0])) {
          addNewPanelInMenu(this.tabPanels[0], !checkPanel);
        }
      }

      let newPanel = {
        "id": newPanelId,
        "count": 0,
        "label": (label != null) ? label : "New Panel",
        "selectedTab": null,
        "previousSelectedTab": []
      }

      this.tabPanels.push(newPanel);
      addNewPanelInMenu(newPanel, checkPanel);

      // check if selected Panel Exists
      this.makeSureSelectedPanelExists();

      if (id != null && index != -1 && this.tabPanels.length > 1) {
        //force moves the new Panel to the given index
        let previousPanelIndex = (index != null) ? this.tabPanels.findIndex(x => x.id.toString() === index) : null;
        let first = (previousPanelIndex == null) ? true : false;
        this.movePanelObjectAfterAnother(this.tabPanels.length - 1, previousPanelIndex, newPanelId, index, first)
      }

      if ((show && id == null) || (this.tabPanels.length == 1)) {
        this.changeSelectedPanel(newPanel);
      } else if (this.selectedPanel != null) {
        checkPanelInMenu(this.selectedPanel);
      }

      if (tabs != null && tabs.length > 0) {
        //Move tabs to the new Tab Panel
        tabs = this.prepareTabsForPanelMove(tabs, group);
        let lastTab = gBrowser.tabs[gBrowser.tabs.length - 1];
        //extreme case, group last => move last
        try {
          this.moveTabsAfter(tabs, lastTab);
        } catch (error) {
          console.error(error);
        }
        let saveSelectedTab;
        if (tabs.includes(window.gBrowser.selectedTab) ||
          (window.gBrowser.selectedTab.splitview && tabs.includes(window.gBrowser.selectedTab.splitview))) {
          //save in case of last Panel closing
          // which will change the selected tab
          saveSelectedTab = window.gBrowser.selectedTab;
        }
        this.afterTabsForPanelMove(tabs, newPanel, group);
        tabs.forEach(function(cTab) {
          //Special Case
          // if (cTab === lastTab && !group) {
          //   setTreeDepth(cTab, 0);
          //   removeOpener(cTab);
          // }
          if (show) {
            if (cTab.splitViewId != null) {
              cTab.tabs.forEach((splittab) => unHideTab(splittab));
            } else
              unHideTab(cTab);
          } else {
            if (cTab.splitViewId != null) {
              cTab.tabs.forEach((splittab) => hideTab(splittab));
            } else
              hideTab(cTab);
          }
        }, this);
        if (show) {
          if (saveSelectedTab != null) {
            window.gBrowser.selectedTab = saveSelectedTab;
          }
          if (tabs.includes(window.gBrowser.selectedTab) ||
            (window.gBrowser.selectedTab.splitview && tabs.includes(window.gBrowser.selectedTab.splitview))) {
            window.gBrowser.selectedTabs = window.gBrowser.selectedTab;
          } else {
            window.gBrowser.selectedTabs = tabs[0];
            window.gBrowser.selectedTab = tabs[0];
          }
          this.tabPanelShow(newPanel);
        }
      } else if (id == null) {
        //Open new tab for the new Tab Panel
        let newTab = window.gBrowser.addTab(
          window.BROWSER_NEW_TAB_URL, {
            triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal(),
          }
        );
        if (!newTab) {
          throw new Error("Could not open new tab.");
        }
        setPanel(newTab, newPanel, window);
        window.gBrowser.selectedTab = newTab;
        this.tabPanelShow(newPanel);
      }
      updatePinnedTabsHeight();
      return newPanel;
    },

    movePanel: function(panelId, beforePanelId) {
      panelId = panelId.toString();
      let panel = this.tabPanels.find(x => x.id.toString() === panelId);
      if (!panel) {
        return;
      }
      let position;
      let beforePanel;
      let indexOfBeforePanel;
      let afterMove = false;
      if (beforePanelId != null) {
        beforePanelId = beforePanelId.toString();
        beforePanel = this.tabPanels.find(x => x.id.toString() === beforePanelId);
        if (!beforePanel) {
          return;
        }
        // Find the first tab of the next-to-be Panel
        let pTab = gBrowser.tabs.find(tab => !tab.pinned && tab.hasAttribute("panel-id") && tab.getAttribute("panel-id") === beforePanelId);

        if (!isTab(pTab)) {
          // No tab to move before found
          // Check for pinned tabs
          pTab = gBrowser.tabs.find(tab => tab.pinned && tab.hasAttribute("panel-id") && tab.getAttribute("panel-id") === beforePanelId);
          if (!isTab(pTab)) {
            return positionPinnedTabsBasedOnTabPanelIndex(null, panel);
          }
          indexOfBeforePanel = nativeTreeTabs.tabPanels.indexOf(beforePanel);
          if (indexOfBeforePanel === nativeTreeTabs.tabPanels.length - 1) {
            // last => move to end
            position = null;
          } else {
            // Make it work for up and down move => <0 ++ kai this.tabPanels.length > 0,--
            // analoga an pige panw i katw
            while (position == null && indexOfBeforePanel < this.tabPanels.length) {
              let previousBeforePanel = this.tabPanels[indexOfBeforePanel + 1];
              let previousBeforePanelId = previousBeforePanel.id.toString();
              pTab = gBrowser.tabs.find(tab => !tab.pinned && tab.hasAttribute("panel-id") && tab.getAttribute("panel-id") === previousBeforePanelId);
              if (isTab(pTab)) {
                position = pTab;
                // afterMove = true;
                afterMove = false;

                break;
              }
              indexOfBeforePanel++;
            }
            // if (position == null) {
            //   //top of tab strip move XXXXXXX bottom
            //   position = gBrowser.tabs[gBrowser.pinnedTabCount];
            //   //bug this fails if every single taab is pinned?
            //   if (gBrowser.pinnedTabCount < gBrowser.tabs.length && position.getAttribute("panel-id") === panelId) {
            //     //tabs already in correct position only array is wrong
            //     let indexOfPanel = nativeTreeTabs.tabPanels.indexOf(panel);
            //     moveItemInTheArray(nativeTreeTabs.tabPanels, indexOfPanel, indexOfBeforePanel);
            //     return positionPinnedTabsBasedOnTabPanelIndex(null, panel);
            //   }
            // }
          }
        } else {
          position = pTab;
        }
      }

      let tabsToMove = [];
      let pinnedTabs = [];

      gBrowser.tabs.forEach(function(aTab) {
        if (aTab.hasAttribute("panel-id")) {
          if (aTab.getAttribute("panel-id") === panelId) {
            if (!aTab.pinned) {
              tabsToMove.push(aTab);
              skipNextMoveCheck(aTab);
            } else {
              pinnedTabs.push(aTab);
            }
          }
        }
      }, this);

      //Change Panel position in Panel array and move tabs
      //Also fix position in tab ContextMenu Panel move menu  
      let tabContextMenupopup = document.getElementById("tab-context-panel-actions");
      let indexOfPanel = nativeTreeTabs.tabPanels.indexOf(panel);
      let contextItem = tabContextMenupopup.querySelector('#moveTo-panel-' + panel.id.toString());

      if (position != null) {
        indexOfBeforePanel = nativeTreeTabs.tabPanels.indexOf(beforePanel);
        //downwards move
        if (indexOfBeforePanel > indexOfPanel) {
          indexOfBeforePanel = indexOfBeforePanel - 1;
        }
        moveItemInTheArray(nativeTreeTabs.tabPanels, indexOfPanel, indexOfBeforePanel);
        let prevItemContext = tabContextMenupopup.querySelector('#moveTo-panel-' + beforePanelId.toString());
        if (tabContextMenupopup && contextItem && prevItemContext) {
          tabContextMenupopup.insertBefore(contextItem, prevItemContext);
        }
        if (position != null && tabsToMove.length != 0) {
          if (afterMove == false) {
            nativeTreeTabs.moveTabsBefore(tabsToMove, position);
          } else {
            nativeTreeTabs.moveTabsAfter(tabsToMove, position);
          }
        }
      } else {
        let lastIndex = nativeTreeTabs.tabPanels.length - 1;
        moveItemInTheArray(nativeTreeTabs.tabPanels, indexOfPanel, lastIndex);
        if (tabContextMenupopup && contextItem) {
          tabContextMenupopup.lastChild.after(contextItem);
        }
        if (tabsToMove.length != 0) {
          nativeTreeTabs.moveTabsAfter(tabsToMove, gBrowser.tabs[gBrowser.tabs.length - 1]);
        }
      }
      tabsToMove.forEach(function(cTab) {
        removeSkipNextMoveCheck(cTab);
      }, this);

      //fix pinned tabs too
      positionPinnedTabsBasedOnTabPanelIndex(pinnedTabs, panel);

      function positionPinnedTabsBasedOnTabPanelIndex(pinnedTabs, panel) {
        if (pinnedTabs == null) {
          pinnedTabs = [];
          gBrowser.pinnedTabsContainer.childNodes.forEach(function(cTab) {
            if (cTab.hasAttribute("panel-id")) {
              if (cTab.getAttribute("panel-id") === panelId) {
                pinnedTabs.push(cTab);
                skipNextMoveCheck(cTab);
              }
            }
          }, this);
        } else {
          pinnedTabs.forEach(function(cTab) {
            skipNextMoveCheck(cTab);
          }, this);
        }
        if (pinnedTabs.length > 0) {
          //cheat move them to the end first
          gBrowser.moveTabsAfter(pinnedTabs, gBrowser.tabs[gBrowser.pinnedTabCount - 1]);
          pinnedTabs.forEach(function(cTab) {
            removeSkipNextMoveCheck(cTab);
          }, this);
          let panelId = panel.id.toString();
          let panelIndex = nativeTreeTabs.tabPanels.findIndex(x => x.id.toString() === panelId);
          moveTabsAccordingToTheirPanelIndex(getPreviousTab(pinnedTabs[0]), pinnedTabs, panelId, panelIndex);
        }
      }
    },

    tabPanelGetId: function(panel) {
      //receive id or Panel object return id to string 
      let panelId;
      if (panel.id != null) {
        if (!this.tabPanels.includes(panel)) {
          panel = null;
        } else {
          panelId = panel.id.toString();
        }
      } else {
        panelId = panel.toString();
        panel = this.tabPanels.find(x => x.id.toString() === panelId);
      }
      if (!panel) {
        return -1;
      }
      return panelId.toString();
    },

    getTabPanelTabs: function(panel, reverse = false) {
      let panelId = this.tabPanelGetId(panel);
      if (panelId == -1) {
        return;
      }
      if (reverse)
        return gBrowser.tabs.filter(t => t.hasAttribute("panel-id") && t.getAttribute("panel-id") != panelId);
      return gBrowser.tabs.filter(t => t.hasAttribute("panel-id") && t.getAttribute("panel-id") == panelId);
    },

    getTabPaneGroups: function(panel) {
      let panelId = this.tabPanelGetId(panel);
      if (panelId == -1) {
        return;
      }
      return gBrowser.tabGroups.filter(g => g.tabs[0].hasAttribute("panel-id") && g.tabs[0].getAttribute("panel-id") == panelId);
    },

    tabPanelClose: function(panel) {
      let tabs = this.getTabPanelTabs(panel);
      let animate, suppressWarnAboutClosingWindow;
      window.gBrowser.removeTabs(tabs, animate = false, suppressWarnAboutClosingWindow = false);
    },

    tabPanelReloadAll: function(panel) {
      let tabs = this.getTabPanelTabs(panel);
      gBrowser.reloadTabs(tabs);
    },

    tabPanelUnloadAllExpect: function(panel) {
      this.tabPanelShow(panel);
      let reverse;
      let tabs = this.getTabPanelTabs(panel, reverse = true);
      let pinned = tabs.filter(t => t.pinned && !t.hasAttribute("discarded"));
      pinned.forEach((t) => {
        t.setAttribute("scriptDiscarded", "")
      });
      gBrowser.explicitUnloadTabs(tabs);
    },

    tabPanelUnloadAll: function(panel) {
      let tabs = this.getTabPanelTabs(panel);
      let pinned = tabs.filter(t => t.pinned && !t.hasAttribute("discarded"));
      pinned.forEach((t) => {
        t.setAttribute("scriptDiscarded", "")
      });
      gBrowser.explicitUnloadTabs(tabs);
    },

    tabPanelBookmark: function(panel) {
      let tabs = this.getTabPanelTabs(panel);
      PlacesCommandHook.bookmarkTabs(tabs);
    },

    tabPanelCollapseTrees: function(panel, uncollapse = false) {
      let tabs = this.getTabPanelTabs(panel);
      let selectedRoot = getTreeRoot(gBrowser.selectedTab);
      tabs.forEach((tab) => {
        if (uncollapse) {
          if (tab.hasAttribute("twisted-root")) {
            this.toggleTwist(tab);
          }
        } else if (tab != selectedRoot)
          if (getTreeDepth(tab) == 0) {
            let forced;
            this.toggleTwist(tab, forced = true);
          }
      });
    },
    tabPanelCollapseGroups: function(panel, uncollapse = false) {
      let groups = this.getTabPaneGroups(panel);
      let selectedRoot = getTreeRoot(gBrowser.selectedTab);
      groups.forEach((group) => {
        if (uncollapse)
          group.collapsed = false;

        else if (!group.tabs.includes(gBrowser.selectedTab)) {
          group.collapsed = true;
        }
      });
    },

    tabPanelShow: function(panel, changeSelectedTab = true) {
      let panelId;
      if (panel.id != null) {
        if (!this.tabPanels.includes(panel)) {
          panel = null;
        } else {
          panelId = panel.id.toString();
        }
      } else {
        panelId = panel.toString();
        panel = this.tabPanels.find(x => x.id.toString() === panelId);
      }
      if (panel == null) {
        return;
      }
      // The first tab of the Panel
      let panelTopTab = null;
      panelId = panelId.toString();
      this.changeSelectedPanel(panel);

      let alwaysOnGlobal = true;
      gBrowser.pinnedTabsContainer.childNodes.forEach(function(cTab) {
        if (cTab.globalPinned && cTab.hasAttribute("alwaysOn")) {
          alwaysOnGlobal = false;
        }
      }, this);
      //Hide other Panels tabs, show this Panel tabs
      gBrowser.tabs.forEach(function(aTab) {
        if (aTab.hasAttribute("panel-id")) {
          if (aTab.getAttribute("panel-id") === panelId) {
            if (panelTopTab == null && ((tabVisibleNoNest(aTab) || inNoCollapsedGroup(aTab)) && unloadedCheck(aTab))) {
              panelTopTab = aTab;
            }
            unHideTab(aTab, alwaysOnGlobal);
            if (aTab.pinned && ((aTab.hasAttribute("pending") && aTab.getAttribute("pending") == "true") || aTab.hasAttribute("discarded"))) {
              if (aTab.hasAttribute("scriptDiscarded")) {
                aTab.removeAttribute("scriptDiscarded");
                gBrowser.reloadTab(aTab);
              }
            }
          } else if (!aTab.hasAttribute("tabPanel-hidden") && aTab.hasAttribute("panel-id")) {
            hideTab(aTab);
          }
        }
      }, this);
      if (changeSelectedTab) {
        //Show the last selected tab of the Panel if it exists
        // else show the first (top) tab of the Panel
        let pSTab = panel.selectedTab;
        if (pSTab == null || pSTab.getAttribute("panel-id") != panel.id || !window.gBrowser.tabs.includes(pSTab) || !(tabVisibleNoNest(pSTab) || inNoCollapsedGroup(pSTab))) {
          while (panel.previousSelectedTab.length > 0 && (pSTab == null || (!window.gBrowser.tabs.includes(pSTab) || pSTab.getAttribute("panel-id") != panel.id || !(tabVisibleNoNest(pSTab) || inNoCollapsedGroup(pSTab))))) {
            pSTab = panel.previousSelectedTab.pop();
          }
        }
        if (pSTab && window.gBrowser.tabs.includes(pSTab) && (tabVisibleNoNest(pSTab) || inNoCollapsedGroup(pSTab)) && unloadedCheck(pSTab) &&
          pSTab.getAttribute("panel-id") === panelId) {
          window.gBrowser.selectedTab = pSTab;
        } else if (panelTopTab != null) {
          window.gBrowser.selectedTab = panelTopTab;
        } else {
          let findTab = window.gBrowser.tabContainer.allTabs.find(tab => (tabVisibleNoNest(tab) || inNoCollapsedGroup(tab)) && unloadedCheck(tab) && tab.getAttribute("panel-id") === panelId);
          if (findTab == null) {
            findTab = window.gBrowser.tabContainer.allTabs.find(tab => (tabVisibleNoNest(tab) || inNoCollapsedGroup(tab)) && tab.getAttribute("panel-id") === panelId);
          }
          if (findTab == null) {
            findTab = window.gBrowser.tabContainer.allTabs.find(tab => tab.getAttribute("panel-id") === panelId && !tab.hasAttribute("nestTab"));
          }
          if (findTab == null) {
            let newTab = window.gBrowser.addTab(
              window.BROWSER_NEW_TAB_URL, {
                triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal(),
              }
            );
            if (!newTab) {
              throw new Error("Could not open new tab.");
            }
            setPanel(newTab, panel, window);
            window.gBrowser.selectedTab = newTab;
          } else {
            window.gBrowser.selectedTab = findTab;
          }
        }
      }
      updatePinnedTabsHeight();
    },

    cycleTabPanels: function(dir = 1) {
      if (this.tabPanels.length < 2) {
        return;
      }
      let nextPanelIndex = this.tabPanels.indexOf(this.selectedPanel) + dir;
      if (nextPanelIndex > this.tabPanels.length - 1) {
        nextPanelIndex = 0;
      } else if (nextPanelIndex < 0) {
        nextPanelIndex = this.tabPanels.length - 1;
      }
      this.tabPanelShow(this.tabPanels[nextPanelIndex])
    },

    moveTabsToPanel: function(tabsToMove, panel, forceShow = false, group = false) {
      let panelId = panel.id.toString();
      if (tabsToMove.length && tabsToMove.length < 1)
        return;
      //noMove -1 move to start, 0 leave them, 1 move after
      let noMove = 1;
      let lastTab = gBrowser.tabs[gBrowser.tabs.length - 1];
      let previousTab = lastTab;
      let found = false;
      //Find Panel position in the tab strip [panel1 tabs][panel2 tabs][panel3 tabs]...
      if (lastTab.hasAttribute("panel-id") && lastTab.getAttribute("panel-id") === panelId) {
        previousTab = lastTab;
      } else {
        previousTab = gBrowser.tabContainer.findNextTab(lastTab, {
          direction: -1,
          wrap: true,
          filter: tab => tab.hasAttribute("panel-id") && tab.getAttribute("panel-id") === panelId && !tab.pinned,
        });
      }
      if (previousTab == null && this.tabPanels.includes(panel)) {
        let possiblePinned = gBrowser.tabContainer.findNextTab(lastTab, {
          direction: -1,
          wrap: true,
          filter: tab => tab.hasAttribute("panel-id") && tab.getAttribute("panel-id") === panelId,
        });
        if (possiblePinned != null) {
          let prvPanelIndex = this.tabPanels.indexOf(panel) - 1;

          let prvPanel;
          let previousPanelTab = null;
          while (previousPanelTab == null || tabsToMove.includes(previousPanelTab)) {
            if (tabsToMove.includes(previousPanelTab)) {
              //the tabs are in the correct position already +> no need to move them
              noMove = 0;
              previousPanelTab = null;
              break;
            }
            if (prvPanelIndex < 0)
              break;
            prvPanel = this.tabPanels[prvPanelIndex];
            let prvPanelId = prvPanel.id;
            previousPanelTab = gBrowser.tabContainer.findNextTab(lastTab, {
              direction: -1,
              wrap: true,
              filter: tab => tab.hasAttribute("panel-id") && tab.getAttribute("panel-id") === prvPanelId && !tab.pinned,
            });
            prvPanelIndex = prvPanelIndex - 1;
          }
          if (previousPanelTab != null)
            previousTab = previousPanelTab;
          else if (noMove == 1) {
            noMove = -1;
          }
        }
      }

      if (previousTab != null || noMove != 1) {

        tabsToMove = this.prepareTabsForPanelMove(tabsToMove, group);
        //Force select the new Panel when switching
        // if the selected tab is set to move
        // Check before setting the Tab Panel, because 
        // the selected tab might change (if the Panel closes)
        let saveSelectedTab;
        if (tabsToMove.includes(gBrowser.selectedTab) ||
          (window.gBrowser.selectedTab.splitview && tabsToMove.includes(window.gBrowser.selectedTab.splitview))) {
          saveSelectedTab = gBrowser.selectedTab;
        }
        try {
          if (noMove == 1)
            nativeTreeTabs.moveTabsAfter(tabsToMove, previousTab);
          else if (noMove == -1)
            nativeTreeTabs.moveTabsToStart(tabsToMove, previousTab);
        } catch (error) {
          console.error(error);
        }
        this.afterTabsForPanelMove(tabsToMove, panel, group);
        if (saveSelectedTab != null) {
          gBrowser.selectedTab = saveSelectedTab;
        }
        if (forceShow || tabsToMove.includes(window.gBrowser.selectedTab) ||
          (window.gBrowser.selectedTab.splitview && tabsToMove.includes(window.gBrowser.selectedTab.splitview))) {
          let changeSelectedTab;
          this.tabPanelShow(panel, changeSelectedTab = false);
          if (!tabsToMove.includes(gBrowser.selectedTab)) {
            gBrowser.selectedTabs = tabsToMove[0];
            gBrowser.selectedTab = tabsToMove[0];
          } else {
            window.gBrowser.selectedTabs = window.gBrowser.selectedTab;
          }
        } else {
          tabsToMove.forEach(function(cTab) {
            if (cTab.splitViewId != null) {
              cTab.tabs.forEach((splittab) => hideTab(splittab));
            } else
              hideTab(cTab);
          }, this);
          window.gBrowser.selectedTabs = window.gBrowser.selectedTab;
        }
      }
      gBrowser.clearMultiSelectedTabs();
    },

    groupCountUpdate: function(group) {
      let counter = group.querySelector(".group-tab-counter:not([default-group-type])");
      let counter2 = group.querySelector(".group-tab-counter[default-group-type]");
      let tabGroupLabel;

      if (counter == null) {
        counter = document.createElement("h1");
        counter.setAttribute("class", "group-tab-counter");
        tabGroupLabel = group.querySelector(".tab-group-label");
        tabGroupLabel.appendChild(counter);
      }
      if (counter2 == null) {
        counter2 = document.createElement("h1");
        counter2.setAttribute("class", "group-tab-counter");
        counter2.setAttribute("default-group-type", "");
        tabGroupLabel = (tabGroupLabel == null) ? group.querySelector(".tab-group-label") : tabGroupLabel;
        tabGroupLabel.after(counter2);
      }
      if (counter != null) {
        counter.innerText = `(${group.tabs.length})`;
      }
      if (counter2 != null) {
        counter2.innerText = `(${group.tabs.length})`;
      }
      if (group.updateCounter !== true) {
        // Catch rename which removes/adds new label nodes 
        group.updateCounter = true;
        const observer = new MutationObserver((mutations) => {
          for (const m of mutations) {
            if (m.attributeName === "label") {
              this.groupCountUpdate(group);
            }
          }
        });

        observer.observe(group, {
          attributes: true,
          subtree: false
        });
        this.observersList.push(observer);
      }


    },

    panelHeaderCountUpdate: function() {
      let counter = document.getElementById('tab-panels-counter');
      if (counter == null) return;
      counter.innerText = "(" + this.selectedPanel.count + ")";
    },

    panelIncreaseCount: function(panel) {
      if (panel == null) {
        return;
      }
      panel.count++;
      if (this.selectedPanel === panel) {
        this.panelHeaderCountUpdate();
      }
    },

    panelDecreaseCount: function(panelId, aTab = null) {
      panelId = panelId.toString();
      let panel = this.tabPanels.find(x => x.id.toString() === panelId);
      if (panel == null) {
        return;
      }
      if (panel.count === 1) {
        //Remove Panel with zero tabs
        this.removePanel(panel, aTab);
      } else {
        panel.count--;
        if (this.selectedPanel === panel) {
          this.panelHeaderCountUpdate();
        }
      }
    },

    replaceTabsPanelLabel: function(panel) {
      if (panel == null) {
        return;
      }
      let panelId = panel.id.toString();
      let label = panel.label.toString();
      //Replace tabs saved Panel label
      let tabs = this.getTabPanelTabs(panel);
      tabs.forEach(function(aTab) {
        setCustomTabValue(aTab, "panel-label", panel.label);
      }, this);
      if (panelId === "0") {
        setPref("treeTabs.defaultPanelName", label);
      }
    },

    changeSelectedPanel: function(panel) {
      if (panel == null) {
        return;
      }
      let panelId = panel.id.toString();
      if (this.selectedPanel != null && this.selectedPanel.id.toString() === panelId) {
        this.selectedPanel.selectedTab = gBrowser.selectedTab;
        checkPanelInMenu(panel);
        this.updatePanelHeaderIcon(panel);
        this.panelHeaderCountUpdate();
        return;
      }
      if (this.tabPanels.includes(this.selectedPanel)) {
        this.previousSelectedPanel = this.selectedPanel;
        if (this.previousSelectedPanel.selectedTab == null) {
          if (window.gBrowser.selectedTab.getAttribute("panel-id") == this.previousSelectedPanel.id.toString()) {
            this.previousSelectedPanel.selectedTab = window.gBrowser.selectedTab;
          }
        }
      }
      this.selectedPanel = panel;
      checkPanelInMenu(panel);
      this.panelHeaderCountUpdate();
      this.updatePanelHeaderIcon(panel);
    },

    indentTab: function(dir) {
      let tabs = (dir === "in") ? window.gBrowser.selectedTabs : window.gBrowser.selectedTabs.slice().reverse();
      let splitViewsFound = [];
      tabs.forEach(function(aTab) {
        if (aTab.pinned || aTab.hasAttribute("tabPanel-hidden")) {
          return;
        }
        if (aTab.splitview) {
          aTab = aTab.splitview;
          if (splitViewsFound.includes(aTab)) {
            return;
          }
          splitViewsFound.push(aTab);
        }
        let rootTab = getRootTab(aTab);
        if (rootTab && multiSelected(rootTab)) {
          return;
        }
        // let aTab = window.gBrowser.selectedTab;
        let treeDepth = getTreeDepth(aTab);
        let previousTab = aTab.previousSibling;
        if (previousTab && previousTab.splitViewId)
          previousTab = previousTab.tabs[0];
        if (dir === "in") {
          if (isTab(previousTab) && !previousTab.hasAttribute("tabPanel-hidden")) {
            let previousTabDepth = getTreeDepth(previousTab);
            if (treeDepth + 1 < previousTabDepth + 2) {
              setTreeDepth(aTab, treeDepth + 1);
              setOpener(aTab, getRootTab(aTab));
              nativeTreeTabs.updateChildrenLite(aTab, treeDepth, true);
            }
          }
        } else {
          let nextTab = getNextTab(getLastInTree(aTab));

          if (nextTab && !nextTab.hasAttribute("tabPanel-hidden")) {
            let nextTabDepth = getTreeDepth(nextTab);
            if (treeDepth == nextTabDepth && !multiSelected(nextTab)) {
              return;
            }
          }
          if (treeDepth > 0) {
            if (previousTab.hasAttribute("nestTab")) {
              gBrowser.removeTab(previousTab);
            }
            setTreeDepth(aTab, treeDepth - 1);
            setOpener(aTab, getRootTab(aTab));
            nativeTreeTabs.updateChildrenLite(aTab, treeDepth, true);
          }
        }
      });
    },
    moveTab: function(dir) {
      let moveAll = false;
      let moveContext = {
        metricsContext: gBrowser.TabMetrics.userTriggeredContext(
          gBrowser.TabMetrics.METRIC_SOURCE.DRAG_AND_DROP
        )
      };
      let tabsToMove = [];
      let groupsToMove = [];
      let groupsChecked = [];
      let nestChecked = [];
      let nestsToMove = [];
      let splitViewsFound = [];

      window.gBrowser.selectedTabs.forEach(function(aTab) {
        if (aTab.hasAttribute("moving-by-key")) {
          return;
        }
        let groupPush = false;
        let nestPush = false;

        if (aTab.splitview) {
          //replaces split view childnodes with their splitview itself
          if (!splitViewsFound.includes(aTab.splitview)) {
            aTab = (aTab.splitview);
            splitViewsFound.push(aTab.splitview);
          } else {
            return;
          }
        }

        if (aTab.group) {
          if (!groupsChecked.includes(aTab.group)) {
            if (checkGroupRoots(aTab)) {
              groupsToMove.push(aTab.group);
              moveAll = true;
              tabsToMove.push(aTab.group);
            } else {
              groupPush = true;
            }
            groupsChecked.push(aTab.group);
          } else if (!groupsToMove.includes(aTab.group)) {
            groupPush = true;
          }
        } else {
          groupPush = true;
        }

        let nest = inNest(aTab);

        if (nest != null) {
          if (!nestChecked.includes(nest)) {
            if (checkNest(nest, window.gBrowser.selectedTabs)) {
              nestsToMove.push(nest);
              tabsToMove.push(nest);
            } else {
              nestPush = true;
            }
            nestChecked.push(nest);
          } else if (!nestsToMove.includes(nest)) {
            nestPush = true;
          }
        } else {
          nestPush = true;
        }

        if (nestPush && groupPush) {
          tabsToMove.push(aTab);
        }

        if (aTab.splitViewId != null) {
          aTab.tabs.forEach((t) => t.setAttribute("moving-by-key", "true"));
        } else {
          aTab.setAttribute("moving-by-key", "true");
        }
        let aTabDepth = getTreeDepth(aTab);
        let nextTab = getNextTab(aTab);
        while (isTab(nextTab)) {
          let nextTabDepth = getTreeDepth(nextTab);
          if (nextTabDepth != null && nextTabDepth <= aTabDepth) {
            break;
          }
          nextTab.setAttribute("moving-by-key", "true");
          nextTab = getNextTab(nextTab);
        }
      });
      //reverse order for top to bottom moving
      let tabs = (dir === "down") ? tabsToMove.slice().reverse() : tabsToMove;

      tabs.forEach(function(aTab) {
        let aTabDepth = getTreeDepth(aTab);

        if (moveAll) {
          //A whole tab group is selected
          // skip indent changes just hop over tabs
          // *for all selected (change this?)
          let prevPosition = getPosition(aTab);
          let trueNextTab;
          let trueNextTabDepth;

          if (dir === "up") {
            let previousTab = getPreviousTab(aTab);
            while (previousTab && previousTab.hasAttribute("hidden-child")) {
              previousTab = getPreviousTab(previousTab);
            }
            if (isTab(previousTab) && !previousTab.hasAttribute("tabPanel-hidden") && !previousTab.hasAttribute("moving-by-key")) {
              let root = (getTreeDepth(previousTab) == 0) ? previousTab : getClosestZeroDepthTab(previousTab, "up");
              if (root != null) {
                if (aTab.tagName != "tab-group") {
                  trueNextTab = getNextTab(aTab);
                  trueNextTabDepth = (trueNextTab) ? getTreeDepth(trueNextTab) : null;
                  if (trueNextTabDepth && trueNextTabDepth > aTabDepth) {
                    setTreeDepth(trueNextTab, 0);
                  }
                } else {
                  aTab.tabs.forEach(function(tab) {
                    skipNextMoveCheck(tab);
                  }, this);
                }
                nativeTreeTabs.moveTabBefore(aTab, root);
              }
            }
          } else {
            let nextTab = getNextTab(aTab);

            if (aTab.tagName != "tab-group") {
              while (isTab(nextTab)) {
                nextTabDepth = getTreeDepth(nextTab);
                if (nextTabDepth <= aTabDepth || nextTab.hasAttribute("tabPanel-hidden")) {
                  break;
                }
                nextTab = getNextTab(nextTab);
              }
            }
            if (nextTab && nextTab.hasAttribute("twisted-root")) {
              let child = getNextTab(nextTab);
              while (child && (child.hasAttribute("hidden-child") || getTreeDepth(child) != 0)) {
                nextTab = child;
                child = getNextTab(nextTab);
              }
            }
            if (isTab(nextTab) && !nextTab.hasAttribute("tabPanel-hidden") && !nextTab.hasAttribute("moving-by-key")) {
              let lastTabInTree = getLastInTree(nextTab);
              if (lastTabInTree != null) {
                if (aTab.tagName != "tab-group") {
                  trueNextTab = getNextTab(aTab);
                  trueNextTabDepth = (trueNextTab) ? getTreeDepth(trueNextTab) : null;
                  if (trueNextTabDepth && trueNextTabDepth > aTabDepth) {
                    setTreeDepth(trueNextTab, 0);
                  }
                } else {
                  aTab.tabs.forEach(function(tab) {
                    skipNextMoveCheck(tab);
                  }, this);
                }
                nativeTreeTabs.moveTabAfter(aTab, lastTabInTree);
              }
            }
          }
          //move finished
          if (aTab.tagName != "tab-group") {
            setTreeDepth(aTab, 0);
            removeOpener(aTab);
            if (trueNextTabDepth && trueNextTabDepth > aTabDepth) {
              setTreeDepth(trueNextTab, trueNextTabDepth);
            }
            nativeTreeTabs.updateChildrenFromIndex(aTab, prevPosition, getPosition(aTab), aTabDepth, false, true);
          } else {
            aTab.tabs.forEach(function(tab) {
              removeSkipNextMoveCheck(tab);
            }, this);
          }
          return;
        }

        if (dir === "up") {
          //move down or stick
          if (getPosition(aTab) > 0 || aTab.group) {
            let previousTab = getPreviousTab(aTab);
            while (previousTab && (previousTab.hasAttribute("moving-by-key") || previousTab.hasAttribute("hidden-child"))) {
              previousTab = getPreviousTab(previousTab);
            }

            if (isTab(previousTab) && !previousTab.hasAttribute("tabPanel-hidden") && !previousTab.hasAttribute("moving-by-key")) {
              //another case when moving out of group

              //leave previous group case
              let leavingGroup = (aTab.group && (!previousTab.group || aTab.group != previousTab.group));
              let enterGroup = (!aTab.group && previousTab.group);
              let previousTabDepth = getTreeDepth(previousTab);

              if (aTabDepth > previousTabDepth || leavingGroup || enterGroup) {
                let nextTab = getNextTab(aTab);
                let nextTabDepth = (nextTab) ? getTreeDepth(nextTab) : null;
                if (nextTabDepth && nextTabDepth > aTabDepth) {
                  setTreeDepth(nextTab, 0);
                }
                // aTab.setAttribute("skipMoveForced","true");
                let prevPosition = getPosition(aTab);
                if (enterGroup) {
                  if (previousTab.group.collapsed) {
                    //hop over collapsed groups
                    gBrowser.moveTabBefore(aTab, previousTab.group);
                  } else {
                    //enter a group case
                    gBrowser.moveTabAfter(aTab, previousTab.group.tabs[previousTab.group.tabs.length - 1], moveContext);
                  }
                } else if (leavingGroup) {
                  gBrowser.moveTabBefore(aTab, aTab.group);
                } else {
                  gBrowser.moveTabBefore(aTab, previousTab);
                }
                if (enterGroup || leavingGroup) {
                  setTreeDepth(aTab, 0);
                  removeOpener(aTab);
                } else if (previousTabDepth != null) {
                  //special case if moving under tree
                  setTreeDepth(aTab, previousTabDepth);
                  copyOpener(aTab, previousTab);
                }
                // removeSkipNextMoveCheck(aTab);
                if (nextTabDepth && nextTabDepth > aTabDepth) {
                  setTreeDepth(nextTab, nextTabDepth);
                }
                // aTabDepth aTabDepth = getTreeDepth(aTab);
                nativeTreeTabs.updateChildrenFromIndex(aTab, prevPosition, getPosition(aTab), aTabDepth, false, true);
              } else if (aTabDepth < previousTabDepth) {
                setTreeDepth(aTab, previousTabDepth);
                setOpener(aTab, copyOpener(aTab, previousTab));
                nativeTreeTabs.updateChildrenLite(aTab, aTabDepth, true);
              } else if (aTabDepth == previousTabDepth) {
                setTreeDepth(aTab, previousTabDepth + 1);
                setOpener(aTab, setOpener(aTab, previousTab));
                nativeTreeTabs.updateChildrenLite(aTab, aTabDepth, true);
              }
            } else if (aTab.group) {
              let prevPosition = getPosition(aTab);
              let nextTab = getNextTab(aTab);
              let nextTabDepth = (nextTab) ? getTreeDepth(nextTab) : null;
              if (nextTabDepth && nextTabDepth > aTabDepth) {
                setTreeDepth(nextTab, 0);
              }
              gBrowser.moveTabBefore(aTab, aTab.group, moveContext);
              setTreeDepth(aTab, 0);
              removeOpener(aTab);
              if (nextTabDepth && nextTabDepth > aTabDepth) {
                setTreeDepth(nextTab, nextTabDepth);
              }
              nativeTreeTabs.updateChildrenFromIndex(aTab, prevPosition, getPosition(aTab), aTabDepth, false, true);
            }
          }
        } else {
          //move down or unstick
          let nextTab = getNextTab(aTab);
          let nextTabDepth;
          while (isTab(nextTab)) {
            nextTabDepth = getTreeDepth(nextTab);
            if (nextTabDepth <= aTabDepth || nextTab.hasAttribute("tabPanel-hidden")) {
              break;
            }
            nextTab = getNextTab(nextTab);
          }
          while (nextTab && (nextTab.hasAttribute("moving-by-key") || nextTab.hasAttribute("hidden-child"))) {
            nextTab = getNextTab(nextTab);
          }
          if (isTab(nextTab) && !nextTab.hasAttribute("tabPanel-hidden") && !nextTab.hasAttribute("moving-by-key")) {

            let leavingGroup = (aTabDepth == 0 && aTab.group && (!nextTab.group || aTab.group != nextTab.group));
            let enterGroup = (!aTab.group && nextTab.group);
            if (aTabDepth == nextTabDepth || (aTabDepth == 0 && enterGroup) || leavingGroup) {
              let trueNextTab = getNextTab(aTab);
              let trueNextTabDepth = (trueNextTab) ? getTreeDepth(trueNextTab) : null;
              if (trueNextTabDepth && trueNextTabDepth > aTabDepth) {
                setTreeDepth(trueNextTab, 0);
              }
              // aTab.setAttribute("skipMoveForced","true");
              let prevPosition = getPosition(aTab);
              if (enterGroup) {
                if (nextTab.group.collapsed) {
                  //hop over collapsed groups
                  gBrowser.moveTabAfter(aTab, nextTab.group, moveContext);
                } else {
                  //enter a group case
                  gBrowser.moveTabBefore(aTab, nextTab.group.tabs[0], moveContext);
                }
                setTreeDepth(aTab, 0);
                removeOpener(aTab);
              } else if (leavingGroup) {
                //leave previous group case
                gBrowser.moveTabAfter(aTab, aTab.group, moveContext);
              } else {
                gBrowser.moveTabAfter(aTab, nextTab);
                setTreeDepth(aTab, nextTabDepth + 1);
                setOpener(aTab, nextTab);
              }
              // removeSkipNextMoveCheck(aTab);
              if (trueNextTabDepth && trueNextTabDepth > aTabDepth) {
                setTreeDepth(trueNextTab, trueNextTabDepth);
              }
              // aTabDepth = getTreeDepth(aTab);
              nativeTreeTabs.updateChildrenFromIndex(aTab, prevPosition, getPosition(aTab), aTabDepth, false, true);
              // nativeTreeTabs.updateChildrenLite(aTab, aTabDepth, true);
              return;
            }
          }

          if (aTabDepth > 0 && (!isTab(nextTab) || (isTab(nextTab) && (aTabDepth > nextTabDepth || nextTab.hasAttribute("moving-by-key"))))) {
            setTreeDepth(aTab, aTabDepth - 1);
            setOpener(aTab, getRootTab(aTab));
            nativeTreeTabs.updateChildrenLite(aTab, aTabDepth, true);
            return;
          }
          if (aTab.group) {
            let prevPosition = getPosition(aTab);
            let trueNextTab = getNextTab(aTab);
            let trueNextTabDepth = (trueNextTab) ? getTreeDepth(trueNextTab) : null;
            if (trueNextTabDepth && trueNextTabDepth > aTabDepth) {
              setTreeDepth(trueNextTab, 0);
            }
            gBrowser.moveTabAfter(aTab, aTab.group, moveContext);
            // setTreeDepth(aTab, 0);
            // removeOpener(aTab);
            if (trueNextTabDepth && trueNextTabDepth > aTabDepth) {
              setTreeDepth(trueNextTab, trueNextTabDepth);
            }
            nativeTreeTabs.updateChildrenFromIndex(aTab, prevPosition, getPosition(aTab), aTabDepth, false, true);
            return
          }
        }
      });
      window.gBrowser.selectedTabs.forEach(function(aTab) {
        if (!aTab.hasAttribute("moving-by-key"))
          return;

        if (aTab.splitview) {
          aTab = aTab.splitview;
        }
        if (aTab.splitViewId) {
          aTab.tabs.forEach((t) => t.removeAttribute("moving-by-key"));
        } else {
          if (!aTab.hasAttribute("moving-by-key"))
            return;
          aTab.removeAttribute("moving-by-key");
        }

        let aTabDepth = getTreeDepth(aTab);
        let nextTab = getNextTab(aTab);
        while (isTab(nextTab)) {
          let nextTabDepth = getTreeDepth(nextTab);
          if (nextTabDepth != null && nextTabDepth <= aTabDepth) {
            break;
          }
          nextTab.removeAttribute("moving-by-key");
          nextTab = getNextTab(nextTab);
        }
      });
    },
  };

/************************************************************/
/*************     Helper Functions segment     *************/
/************************************************************/

  /*==============================*/
  /*       Tab functions         */
  /*==============================*/

  function getNextTab(aTab) {
    //use tabposition?
    if (aTab == null) {
      return;
    }

    let nextTab = aTab.nextSibling;

    if (aTab.splitview) {
      if (aTab.splitview.tabs.indexOf(aTab) === 1) {
        nextTab = aTab.splitview.nextSibling;
      }
    }

    if (aTab.group) {
      if (aTab.group.tabs.indexOf(aTab) === aTab.group.tabs.length - 1) {
        nextTab = aTab.group.nextSibling;
      }
    }

    if (nextTab && nextTab.tagName === "tab-group") {
      nextTab = nextTab.tabs[0];
    }

    if (nextTab && nextTab.splitViewId) return nextTab.tabs[0];
    if (!isTab(nextTab)) return null;
    return nextTab;
  }

  function getPreviousTab(aTab) {

    if (aTab == null) {
      return;
    }
    let previousTab = aTab.previousSibling;

    if (aTab.splitview) {
      if (aTab.splitview.tabs.indexOf(aTab) === 0) {
        previousTab = aTab.splitview.previousSibling;
      }
    }

    if (aTab.group) {
      if (aTab.group.tabs.indexOf(aTab) === 0) {
        previousTab = aTab.group.previousSibling;
      }
    }

    if (previousTab && previousTab.tagName === "tab-group") {
      previousTab = previousTab.tabs[previousTab.tabs.length - 1];
    }

    if (previousTab && previousTab.splitViewId) return previousTab.tabs[1];
    if (!isTab(previousTab)) return null;
    return previousTab;
  }

  function setCustomTabValue(aTab, valueName, value) {
    if (aTab.splitViewId == null) {
      SessionStore.setCustomTabValue(aTab, valueName, value);
    } else {
      aTab.tabs.forEach((tab) => setCustomTabValue(tab, valueName, value));
    }
  }

  function deleteCustomTabValue(aTab, valueName) {
    if (aTab.splitViewId == null) {
      SessionStore.deleteCustomTabValue(aTab, valueName);
    } else {
      aTab.tabs.forEach((tab) => deleteCustomTabValue(tab, valueName));
    }
  }

  function getCustomTabValue(aTab, valueName) {
    if (aTab.splitViewId != null) {
      aTab = aTab.tabs[0];
    }
    return SessionStore.getCustomTabValue(aTab, valueName);
  }

  function getPosition(aTab) {
    if (aTab.splitViewId == null) {
      if (aTab._tPos)
        return aTab._tPos;
      return aTab.index;
    }
    return getPosition(aTab.tabs[0]);
  }

  function skipNextMoveCheck(aTab) {
    if (aTab.splitViewId != null) {
      aTab.tabs.forEach(function(sTab) {
        sTab.setAttribute("skipMoveForced", "true")
      });
    } else {
      aTab.setAttribute("skipMoveForced", "true");
    }
  }

  function removeSkipNextMoveCheck(aTab) {
    if (aTab.splitViewId != null)
      aTab.tabs.forEach(function(sTab) {
        sTab.removeAttribute("skipMoveForced")
      });
    else
      aTab.removeAttribute("skipMoveForced");
  }

  function setTabTreeID(aTab, id) {
    window.nativeTreeTabs.tabsIds.set(id, aTab);
    id = id.toString();
    aTab.setAttribute("tree-id", id);
    setCustomTabValue(aTab, "tree-id", id);
  }

  function setTreeDepth(aTab, depth) {
    depth = parseInt(depth, 10);
    if (isNaN(depth) || depth < 0) {
      console.error("Wrong value for tree depth");
      depth = 0;
    }
    let depthToString = depth.toString();
    if (aTab.splitViewId == null) {
      aTab.setAttribute("tree-depth", depthToString);
      setCustomTabValue(aTab, "tree-depth", depthToString);
    } else {
      aTab.tabs[0].setAttribute("tree-depth", depthToString);
      setCustomTabValue(aTab.tabs[0], "tree-depth", depthToString);
      aTab.tabs[1].setAttribute("tree-depth", depthToString);
      setCustomTabValue(aTab.tabs[1], "tree-depth", depthToString);
    }
    return depth;
  }

  function getTreeDepth(aTab) {
    if (aTab.splitViewId != null) {
      aTab = aTab.tabs[0];
    }
    let depthLevel = aTab.getAttribute("tree-depth");
    if (depthLevel != null) {
      return parseInt(depthLevel, 10);
    }
    return null;
  }

  function hasTreeDepth(aTab) {
    if (aTab.splitViewId != null) {
      aTab = aTab.tabs[0];
    }
    return aTab.hasAttribute("tree-depth");
  }

  function setPanel(aTab, panel, window) {
    if (aTab.closing) {
      return;
    }
    const panelId = panel.id.toString();
    let decrease = false;
    let previousPanel;

    setCustomTabValue(aTab, "panel-id", panelId);
    setCustomTabValue(aTab, "panel-label", panel.label.toString());

    if (panel.icon != null) {
      let iconString = panel.icon.toString() + "," + panel.iconColor.toString();
      setCustomTabValue(aTab, "panel-icon", iconString);
    } else {
      // setTimeout(() => {
      deleteCustomTabValue(aTab, "panel-icon");
      // }, 50);
    }

    if (aTab.hasAttribute("panel-id")) {
      previousPanel = aTab.getAttribute("panel-id");
      if (previousPanel === panelId) {
        return;
      } else {
        decrease = true;
      }
    }

    aTab.setAttribute("panel-id", panelId);
    window.nativeTreeTabs.panelIncreaseCount(panel);
    if (decrease) {
      window.nativeTreeTabs.panelDecreaseCount(previousPanel);
    }
    if (aTab.selected && panel.selectedTab == null) {
      panel.selectedTab = aTab;
    }
  }

  function unPanelTab(aTab) {
    deleteCustomTabValue(aTab, "panel-icon");
    deleteCustomTabValue(aTab, "panel-label");
    deleteCustomTabValue(aTab, "panel-id");

    const previousPanel = aTab.getAttribute("panel-id");
    if (previousPanel) {
      window.nativeTreeTabs.panelDecreaseCount(previousPanel);
    }
    // if(window.nativeTreeTabs.selectedPanel)
    aTab.removeAttribute("panel-id");
  }

  function makeTabBrowserAlwaysOn(aTab) {
    if (aTab.hasAttribute("alwaysOn")) {
      if (aTab.linkedBrowser == null) return;
      let alwaysOnIndicator = aTab.querySelector(".tab-always-on");
      if (alwaysOnIndicator == null)
        addAlwayOnIndicator(aTab);
      setBrowserAlwaysOn(aTab.linkedBrowser);
    }
  }

  function removeTabBrowserAlwaysOn(aTab) {
    if (aTab.hasAttribute("alwaysOn")) {
      let t_BrowserContainer;
      if (aTab.linkedBrowser)
        t_BrowserContainer = getClosest(aTab.linkedBrowser, ".browserSidebarContainer")
      if (t_BrowserContainer == null) return;
      t_BrowserContainer.removeAttribute("pinned");
      t_BrowserContainer.removeAttribute("pinned-left");
      t_BrowserContainer.removeAttribute("pinned-right");
    }
  }

  function unsetAsTwistedRoot(aTab, hardFormat = true) {
    aTab.removeAttribute("twisted-root");
    if (hardFormat) {
      deleteCustomTabValue(aTab, "twisted-root");
    }
    let tCC = aTab.querySelector(".tab-child-count");
    if (tCC != null) tCC.remove();
    let tCC2 = aTab.querySelector(".tab-child-count2");
    if (tCC2 != null) tCC2.remove();
  }

  function findLastGlobalPinned() {
    if (gBrowser.pinnedTabCount > 0) {
      let lastPinned = gBrowser.pinnedTabsContainer.childNodes[gBrowser.pinnedTabCount - 1];
      if (lastPinned.globalPinned) {
        return lastPinned;
      } else {
        return window.gBrowser.tabContainer.findNextTab(lastPinned, {
          direction: -1,
          wrap: false,
          filter: tab => tab.globalPinned,
        });
      }
    }
    return null;
  }

  function findFirstNonGlobalPinned() {
    if (gBrowser.pinnedTabCount > 0) {
      let fistPinned = gBrowser.pinnedTabsContainer.childNodes[0];
      if (!fistPinned.globalPinned) {
        return fistPinned;
      } else {
        return window.gBrowser.tabContainer.findNextTab(fistPinned, {
          direction: 1,
          wrap: false,
          filter: tab => !tab.globalPinned && tab.pinned,
        });
      }
    }
    return null;
  }

  function moveTabAfterLastGlobalPinned(aTab) {
    skipNextMoveCheck(aTab);
    let lastGlobalPinned = findLastGlobalPinned();
    if (lastGlobalPinned != null) {
      nativeTreeTabs.moveTabAfter(aTab, lastGlobalPinned);
    } else if (gBrowser.tabs[0] != aTab) {
      gBrowser.moveTabBefore(aTab, gBrowser.tabs[0]);
    }
    removeSkipNextMoveCheck(aTab);
  }

  function moveTabBeforeNormalPinnedTabs(aTab) {
    skipNextMoveCheck(aTab);
    let firstNormalPinned = findFirstNonGlobalPinned();
    if (firstNormalPinned != null) {
      nativeTreeTabs.moveTabBefore(aTab, firstNormalPinned);
    }
    removeSkipNextMoveCheck(aTab);
  }

  function unGlobalPinTab(aTab) {
    if (aTab.globalPinned) {
      aTab.removeAttribute("global-pinned");
      deleteCustomTabValue(aTab, "global-pinned");
      nativeTreeTabs.makeSureSelectedPanelExists();
      setPanel(aTab, nativeTreeTabs.selectedPanel, window);
      delete aTab.globalPinned;
      correctTabLocationAccordingToPanelId(aTab, nativeTreeTabs.selectedPanel.id, 1);
    }
  }

  function globalPinTab(aTab) {
    // gBrowser.pinTab(aTab)
    if (aTab) {
      if (!aTab.pinned) {
        gBrowser.pinTab(aTab);
      }
      // only for pinned
      unHideTab(aTab);
      setTreeDepth(aTab, 0);
      removeOpener(aTab);
      moveTabBeforeNormalPinnedTabs(aTab);
      aTab.setAttribute("global-pinned", true);
      setCustomTabValue(aTab, "global-pinned", "true");
      aTab.globalPinned = true;
      unPanelTab(aTab);
    }
  }

  function trueHideTab(aTab) {
    if (aTab.globalPinned) {
      return;
    }
    aTab.setAttribute("tabPanel-hidden", true);
    removeTabBrowserAlwaysOn(aTab);
  }

  function hideTab(aTab, panelId) {

    if (aTab.group) {
      aTab.group.tabs.forEach(function(cTab) {
        trueHideTab(cTab);
      });
      if (!aTab.group.hasAttribute("save-state-collapsed"))
        aTab.group.setAttribute("save-state-collapsed", aTab.group.collapsed.toString());
      aTab.group.collapsed = true;
    } else {
      trueHideTab(aTab);
    }
  }

  function unHideTab(aTab, enableAlwaysOn = true) {
    if (aTab.group) {
      aTab.group.tabs.forEach(function(cTab) {
        cTab.removeAttribute("tabPanel-hidden");
        if (enableAlwaysOn) {
          makeTabBrowserAlwaysOn(cTab);
        }
      });
      if (aTab.group.hasAttribute("save-state-collapsed")) {
        let unroll = aTab.group.getAttribute("save-state-collapsed");
        if (unroll == "false") {
          aTab.group.collapsed = false;
        }
        aTab.group.removeAttribute("save-state-collapsed");
      }
    } else {
      aTab.removeAttribute("tabPanel-hidden");
      if (enableAlwaysOn) {
        makeTabBrowserAlwaysOn(aTab);
      }
    }
  }

  function setOpener(aTab, openerTab) {
    if (openerTab == null) {
      removeOpener(aTab);
      return;
    }
    let openerId = openerTab.getAttribute("tree-id");
    if (openerId) {
      if (aTab.splitViewId == null) {
        aTab.openerTab = openerTab;
        setCustomTabValue(aTab, "opener-id", openerId.toString());
        aTab.setAttribute("opener-id", openerId);
        if (aTab.hasAttribute("hidden-child-rootID") && openerId.toString() != aTab.getAttribute("hidden-child-rootID")) {
          aTab.removeAttribute("hidden-child-rootID");
        }
        // if (openerTab.group && aTab.group != openerTab.group) {
        //   // if opener tab is in group, make sure the
        //   // tab is also in the group
        //   openerTab.group.addTabs(aTab);
        // }
      } else {
        aTab.tabs.forEach((tab) => setOpener(tab, openerTab));
      }
    }
  }

  function copyOpener(aTab, originTab) {
    if (originTab == null) return;
    let openerId = originTab.getAttribute("opener-id");
    if (openerId) {
      //Why not use setOpener Here?
      //In case of openerTab and  opener-id mismatch?
      if (aTab.splitViewId == null) {
        aTab.openerTab = originTab.openerTab;
        setCustomTabValue(aTab, "opener-id", openerId.toString());
        aTab.setAttribute("opener-id", openerId);
        if (aTab.hasAttribute("hidden-child-rootID") && openerId.toString() != aTab.getAttribute("hidden-child-rootID")) {
          aTab.removeAttribute("hidden-child-rootID");
        }
      } else {
        aTab.tabs.forEach((tab) => copyOpener(tab, originTab));
      }
    } else {
      removeOpener(aTab);
    }
  }

  function removeOpener(aTab) {
    if (aTab.splitViewId == null) {
      aTab.openerTab = null;
      aTab.removeAttribute("opener-id");
      aTab.removeAttribute("hidden-child-rootID");
      deleteCustomTabValue(aTab, "opener-id");
    } else {
      aTab.tabs.forEach(removeOpener);
    }
  }

  function multiSelected(aTab) {
    if (aTab.splitview && aTab.splitview.tabs.length > 1) {
      aTab = aTab.splitview;
    }
    if (aTab.splitViewId == null) {
      return aTab.multiselected;
    }
    if (aTab.tabs.length == 1)
      return aTab.tabs[0].multiselected;
    return (aTab.tabs[0].multiselected || aTab.tabs[1].multiselected);
  }

  function getTwistedRoot(aTab) {
    if (aTab.splitViewId == null) {
      if (aTab.hasAttribute("hidden-child-rootID")) {
        return aTab.getAttribute("hidden-child-rootID");
      }
    } else return getTwistedRoot(aTab.tabs[0]);
    return null;
  }

  function isHiddenChild(aTab) {
    if (aTab.splitViewId == null) {
      if (aTab.hasAttribute("hidden-child"))
        return true;
      return false;
    } else return isHidden(aTab.tabs[0]);
  }

  function isHidden(aTab) {
    if (aTab.splitViewId == null) {
      if (aTab.hasAttribute("hidden-child") || aTab.hasAttribute("tabPanel-hidden"))
        return true;
      return false;
    } else return isHidden(aTab.tabs[0]);
  }

  function inNoCollapsedGroup(aTab) {
    if (aTab.group && aTab.group.hasAttribute("save-state-collapsed") && aTab.group.getAttribute("save-state-collapsed") == "false" && !aTab.hasAttribute("nestTab"))
      return true;
    return false;
  }

  function visibleNoNestOrInGroup(aTab) {
    if (tabVisibleNoNest(aTab) || aTab.group)
      return true;
    return false;
  }

  function visibleOrInGroup(aTab) {
    if (tabVisible(aTab) || aTab.group)
      return true;
    return false;
  }

  function tabVisibleNoNest(aTab) {
    if (aTab.hasAttribute("nestTab"))
      return false;
    return tabVisible(aTab);
  }

  function tabVisible(aTab) {
    if (aTab.hasAttribute("hidden-child") && nativeTreeTabs.hopOverCollapsedTabs.value) {
      return false;
    }
    return aTab.visible;
  }

  function unloadedCheck(aTab) {
    if (nativeTreeTabs.hopOverUnloadedTabs.value == false)
      return true;
    if ((!aTab.linkedPanel && nativeTreeTabs.hopOverCollapsedTabsIncludeRestoredTabs.value) || aTab.hasAttribute("discarded"))
      return false;
    return true;
  }

  function getPossibleTwistedRoot(aTab) {
    let twistedRoot;
    let twistedRootId = getTwistedRoot(aTab);
    if (twistedRootId != null) {
      twistedRoot = window.nativeTreeTabs.tabsIds.get(twistedRootId);
    }
    return twistedRoot;
  }

  function getAllTwistedRoots(aTab) {
    let twistedRoots = [];
    let root = aTab;
    let seen = new Set();

    while (true) {
      root = getPossibleTwistedRoot(root);
      if (root == null) {
        return twistedRoots;
      }
      if (seen.has(root) || root === aTab) {
        console.warn("Cycle detected in twisted roots", aTab, root);
        return twistedRoots;
      } else {
        twistedRoots.push(root);
        seen.add(root);
      }
    }
  }

  function increaseChildCount(aTab) {
    let root = getRootTab(aTab);
    if (!isTab(root)) {
      return;
    }
    if (root.splitview)
      root = root.splitview.tabs[0];
    while (isTab(root) && (!root.hasAttribute("twisted-root"))) {
      root = getRootTab(root);
      if (root && root.splitview) {
        root = root.splitview.firstChild;
      }
    }
    if (!isTab(root) || (!root.hasAttribute("twisted-root"))) {
      return;
    }
    restoreCount(root);
  }

  function restoreCount(aTab) {
    let hiddenChild = (aTab.splitview) ? getNextTab(aTab.splitview) : getNextTab(aTab);
    let aTabDepth = getTreeDepth(aTab);
    let count = 0;
    while (hiddenChild) {
      let hiddenChildDepth = getTreeDepth(hiddenChild);
      if (hiddenChildDepth == null || hiddenChildDepth <= aTabDepth) {
        break;
      }
      if (!hiddenChild.hasAttribute("nestTab"))
        count++;
      hiddenChild = getNextTab(hiddenChild);
    }
    addTabChildCount(aTab, count);
  }

  function addTabChildCount(aTab, count, unhide = false) {
    let tabChildCount = aTab.querySelector(".tab-child-count");
    let tabChildCount2 = aTab.querySelector(".tab-child-count2");

    if (tabChildCount == null) {
      tabChildCount = document.createElement("label");
      tabChildCount.setAttribute("class", "tab-child-count tab-text");
      tabChildCount2 = document.createElement("label");
      tabChildCount2.setAttribute("class", "tab-child-count2 tab-text");
      let tabIcon = aTab.querySelector(".tab-icon-image");
      tabIcon.after(tabChildCount);
      let tabLabel = aTab.querySelector(".tab-note-icon");
      tabLabel.parentNode.insertBefore(tabChildCount2, tabLabel);
      // let tabLabel = aTab.querySelector(".tab-label");
      // tabLabel.after(tabChildCount);
      // tabLabel.parentNode.style.flexDirection = "row";
    }
    // if (unhide && !aTab.hasAttribute("nestTab")) {
    //maybe add an option to awlays show on nesttab
    ///(would need general update when a new child is added)
    if (unhide) {
      tabChildCount.remove();
      tabChildCount2.remove();
    } else {
      tabChildCount.textContent = count;
      tabChildCount2.textContent = count;
    }
  }

  function setDomainAttr(aTab) {
    if (!isTab(aTab)) return;
    let linkedBrowser = aTab.linkedBrowser;
    if (linkedBrowser == null) return;
    let uri = aTab.linkedBrowser.currentURI;
    let spec = uri.spec;
    let bakedPatterns = ["about", "resource", "chrome", "wyciwyg", "file", "blob", "moz-extension", "jar", "moz-icon", "view-source", "data"];
    let baked = bakedPatterns.some(p => spec.startsWith(p));
    try {
      //BrowserUtils.formatURIForDisplay(uri));
      if (baked) {
        aTab._currentDomain = uri.spec.replace(/[?#].*/, '');
        aTab.setAttribute("domain", aTab._currentDomain);
        return aTab._currentDomain;
        // aTab.setAttribute("domain", spec.split(":")[0]);
      } else {
        let host = uri.host.replace("www.", "");
        aTab.setAttribute("domain", host);
        aTab._currentDomain = host;
        return host;
      }
    } catch (error) {
      console.error(error, spec);
    }
  }

  function compareDomains(url1, url2) {
    // Remove protocol
    let matchPattern = /([a-z0-9-]+\.[a-z]{2,})(?:\/|$)/i;
    let url1Match = url1.match(matchPattern);
    if (url1Match) {
      let url2Match = url2.match(matchPattern);
      if (url2Match && url1Match[1] === url2Match[1]) return true;
    }
    return false;
  }

  function checkNest(nestTab, tabs) {
    if (!isTab(nestTab)) {
      return false;
    }
    let nextTab = getNextTab(nestTab);
    let nestTabDepth = getTreeDepth(nestTab);
    let tabLeft = false;
    while (nextTab) {
      let nextTabTreeDepth = getTreeDepth(nextTab);
      if (nextTabTreeDepth != null && nextTabTreeDepth <= nestTabDepth) {
        break;
      }
      if (nextTabTreeDepth == nestTabDepth + 1 && !tabs.includes(nextTab)) {
        tabLeft = true;
        break;
      }
      nextTab = getNextTab(nextTab);
    }
    if (tabLeft == false) {
      return true;
    }
    return false;
  }

  function inNest(aTab) {
    if (aTab.splitViewId) {
      aTab = aTab.tabs[0];
    }
    if (!isTab(aTab)) {
      return null;
    }
    let root = getRootTab(aTab);
    while (root) {
      if (root.hasAttribute("nestTab")) {
        return root;
      }
      root = getRootTab(root);
    }
    return null;
  }

  function checkGroupRoots(aTab) {
    if (!aTab.group) {
      return false;
    }
    let allIn = aTab.group.tabs.find(x => getTreeDepth(x) == 0 && (!multiSelected(x) && !x.selected));
    if (allIn == null) {
      return true;
    }
    return false;
  }

  function addToHoverTabs(aTab) {
    if (!aTab.hidden && !(aTab.group && aTab.group.collapsed)) {
      let tabs = (aTab.splitview) ? aTab.splitview.tabs : [aTab];

      tabs.forEach(function(tab) {
        if (!isTab(tab)) {
          return;
        }
        nativeTreeTabs.hoverTabs.push(tab);
        tab.setAttribute("multiselected", "");
      }, this);
    }
  }

  /*==============================*/
  /*       Tree functions         */
  /*==============================*/
  function getPositionUnderRoot(rootTab) {
    let newPosition = getPosition(rootTab) + 1;
    return newPosition;
  }

  function getClosestZeroDepthTab(aTab, direction, skipSplitViews = true) {
    let getFollowingTab = (direction == "up") ? getNextTab : getPreviousTab;
    let followingTab = getFollowingTab(aTab);
    while (followingTab != null) {
      if (followingTab.splitview && skipSplitViews) {} else {
        let followingTabTreeDepth = getTreeDepth(followingTab);
        if (followingTabTreeDepth == null || followingTabTreeDepth == 0) {
          return followingTab;
        }
      }
      followingTab = getFollowingTab(followingTab);
    }
    return null;
  }

  function getRootTab(aTab) {
    if (aTab.splitview) {
      aTab = aTab.splitview;
    }
    let aTabDepth = getTreeDepth(aTab);
    if (aTabDepth == 0) return null;
    let previousTab = getPreviousTab(aTab);
    while (isTab(previousTab)) {
      if (getTreeDepth(previousTab) < aTabDepth) {
        return previousTab;
      }
      previousTab = getPreviousTab(previousTab);
    }
    return null;
  }

  function getTreeRoot(aTab) {
    let root = aTab;
    while (isTab(root)) {
      let rootDepth = getTreeDepth(root);
      if (rootDepth == 0)
        return root;
      root = getRootTab(root);
    }
    return null;
  }

  function checkIfIsAncestor(aTab, possibleRoot) {
    if (getTreeDepth(possibleRoot) >= getTreeDepth(aTab))
      return false;
    if (possibleRoot.splitview && possibleRoot.splitview.tabs.length > 1) {
      possibleRoot = possibleRoot.splitview.tabs[1];
    }
    let isAncestor = false;
    let root = getRootTab(aTab);
    while (isTab(root)) {
      if (root == possibleRoot) {
        isAncestor = true;
        break;
      }
      root = getRootTab(root);
    }
    return isAncestor;
  }

  function getLastInTree(aTab) {
    if (aTab.splitview) {
      aTab = aTab.splitview;
    }
    let aTabDepth = getTreeDepth(aTab);
    let nextTab = getNextTab(aTab);
    let toReturn = aTab;
    while (isTab(nextTab)) {
      if (getTreeDepth(nextTab) > aTabDepth) {
        toReturn = nextTab;
        nextTab = getNextTab(nextTab);
      } else {
        break;
      }
    }
    return toReturn;
  }

  function removeTreeOutline(index, aTab) {
    if (aTab.splitViewId != null) {
      index = index + 2;
    }
    let nextTab = gBrowser.tabs[index];
    let count = 0;
    while (nextTab) {
      let outlineStyle = nextTab.querySelector(".tab-background");
      if (outlineStyle == null) return count;
      outlineStyle = outlineStyle.style.outline.toString();
      if (nextTab != aTab && (outlineStyle != "red solid 1px")) break;
      nextTab.querySelector(".tab-background").style.outline = "";
      count = count++;
      nextTab = getNextTab(nextTab);
    }
    return count;
  }

  function outlineTree(aTab, outlineToggle) {
    if (aTab.splitview)
      aTab = aTab.splitview;

    let treeDepth = getTreeDepth(aTab);
    let nextTab = getNextTab(aTab);

    while (nextTab) {
      let nextTabTreeDepth = getTreeDepth(nextTab);
      if (nextTabTreeDepth == null || nextTabTreeDepth <= treeDepth) {
        break;
      }
      if (outlineToggle) nextTab.querySelector(".tab-background").style.outline = "red solid 1px";
      else nextTab.querySelector(".tab-background").style.outline = "";
      nextTab = getNextTab(nextTab);
    }
  }

  function checkInsideMove(rootTab, nextTab, rootlDepth) {
    while (isTab(nextTab)) {
      while (isTab(nextTab) && multiSelected(nextTab)) {
        nextTab = getNextTab(nextTab);
        if (!isTab(nextTab)) return true;
      }
      if (nextTab.splitview) {
        nextTab = nextTab.splitview;
      }
      let nextTabTreeDepth = getTreeDepth(nextTab);
      if (rootTab != nextTab) {
        if (nextTabTreeDepth == null || nextTabTreeDepth <= rootlDepth) {
          break;
        }
      }
      let toCheck;
      if (multiSelected(rootTab))
        toCheck = nextTab;
      else
        //previous tab is used because 
        //moving at the end of the tree is allowed
        toCheck = getPreviousTab(nextTab);;
      if (toCheck === rootTab) {
        return false;
      }
      nextTab = getNextTab(nextTab);
    }
    return true;
  }

  function findLastAccessedInTree(aTab) {
    let treeDepth = getTreeDepth(aTab);
    let nextTab = getNextTab(aTab);
    let currentBest = (nextTab) ? nextTab.getAttribute("tree-id") : null;
    let currentBestTab;
    while (nextTab) {
      let nextTabTreeDepth = getTreeDepth(nextTab);
      if (nextTabTreeDepth == null || nextTabTreeDepth <= treeDepth) {
        break;
      }
      if (nextTab.getAttribute("tree-id") >= currentBest && tabVisible(nextTab) && unloadedCheck(nextTab) && !nextTab.hasAttribute("tabPanel-hidden")) {
        currentBest = nextTab.getAttribute("tree-id");
        currentBestTab = nextTab;
      }
      nextTab = getNextTab(nextTab);
    }
    return currentBestTab;
  }

  //Tab Panels corrections

  function correctTabLocationAccordingToPanelId(aTab, aTabPanelId, dir = -1) {
    if (aTab.pinned) {
      return correctPinnedTabLocationAccordingToPanelId(aTab, aTabPanelId, dir);
    }
    //first tab of a Panel here or a wrong one
    let correction = false;
    let possiblePanelTab = window.gBrowser.tabContainer.findNextTab(aTab, {
      direction: dir,
      wrap: false,
      filter: tab => tab.getAttribute("panel-id") === aTabPanelId && !tab.pinned,
    });
    if (possiblePanelTab) {
      let moveFunction = (dir == -1) ? nativeTreeTabs.moveTabAfter : nativeTreeTabs.moveTabBefore;
      correction = true;
      if (aTab.group) {
        let tabToMoves = aTab.group;
        tabToMoves.tabs.forEach(function(mTab) {
          skipNextMoveCheck(mTab);
        }, this);
        moveFunction.call(this, tabToMoves, possiblePanelTab);
        tabToMoves.tabs.forEach(function(mTab) {
          removeSkipNextMoveCheck(mTab);
        }, this);
      } else {
        skipNextMoveCheck(aTab);
        moveFunction.call(this, aTab, possiblePanelTab);
        removeSkipNextMoveCheck(aTab);
      }
    }
    return correction;
  }

  function fixTabOrPanelPosition(aTab, aTabPanelId, previousStateNextPanelIndex = null, previousStateNextTab = null) {

    let aTabTabPanelIndex = nativeTreeTabs.tabPanels.findIndex(x => x.id.toString() === aTabPanelId);
    if (aTabTabPanelIndex == null || aTabTabPanelIndex < 0) {
      console.error("Tab without Panel was called to fix")
      return;
    }
    let previousTab = getPreviousTab(aTab);
    let previousPanelId = (previousTab != null) ? previousTab.getAttribute("panel-id") : null;
    let previousPanelIndex = (previousPanelId != null) ? nativeTreeTabs.tabPanels.findIndex(x => x.id.toString() === previousPanelId) : null;

    let nextTab = getNextTab(aTab);
    let nextPanelId = (nextTab != null && nextTab.hasAttribute("panel-id")) ? nextTab.getAttribute("panel-id") : null;
    let nextPanelIndex = (nextPanelId != null) ? nativeTreeTabs.tabPanels.findIndex(x => x.id.toString() === nextPanelId) : null;

    // Check for Tab Panel order mismatch by comparing Tab Panel of the tab  with previous and next tabs, Tab Panels.
    if (aTabTabPanelIndex != null && (
        (previousPanelIndex != null && aTabTabPanelIndex < previousPanelIndex) ||
        (nextPanelIndex != null && aTabTabPanelIndex > nextPanelIndex) ||
        (nextPanelIndex == null && previousPanelIndex == null) ||
        (previousPanelIndex != null && nextPanelIndex == null)
      )) {

      let possiblePinnedPanelTab = (gBrowser.pinnedTabCount > 0) ? [...gBrowser.pinnedTabsContainer.childNodes].filter(t => t.getAttribute("panel-id") === aTabPanelId) : null;
      if (possiblePinnedPanelTab != null && possiblePinnedPanelTab.length > 0) {
        // Pinned tab(s) of the same Tab Panel exist
        // respect the Panel order and move the tab 
        // (if its in wrong position)
        // (Edge case of giving priority to pinned tabs 
        // only if the Panel index agrees with them
        // Must have for panels with only pinned tabs 
        // ,or else their new tabs will always open in bottom,
        // with no respect for the Panel index)
        // Should also move the pinned tabs if they are in 
        // wrong position? (Is it possible-Extreme edge case?)
        let correctPosition;
        let moveToStart = false;
        let trueNextPanelIndex = (aTabTabPanelIndex >= nativeTreeTabs.tabPanels.length) ? null : aTabTabPanelIndex + 1;
        let trueNextPanelId = (trueNextPanelIndex != null && nativeTreeTabs.tabPanels.length > trueNextPanelIndex) ? nativeTreeTabs.tabPanels[trueNextPanelIndex].id.toString() : null;

        if (trueNextPanelId == null && nextPanelIndex != null && aTabTabPanelIndex > nextPanelIndex) {
          // Next tab has been initialized before this one
          // and its Panel position is wrong
          // try to make it fix itself
          // "edge case"
          let movedNext = correctTabLocationAccordingToPanelId(nextTab, nextPanelId, -1);
          if (movedNext == false) {
            movedNext = fixTabOrPanelPosition(nextTab, nextPanelId);
          }
          if (movedNext && !(previousStateNextPanelIndex === nextPanelIndex && previousStateNextTab === nextTab)) {
            // Check if it fixed it self
            // avoid infinity loop
            fixTabOrPanelPosition(aTab, aTabPanelId, nextPanelIndex, nextTab);
          }
        }

        while (trueNextPanelId != null) {
          //loop all Panel from the start to find the true next Panel first tab position to put the tab before.
          let possibleCorrection = gBrowser.tabContainer.findNextTab(gBrowser.tabs[gBrowser.pinnedTabCount - 1], {
            direction: 1,
            wrap: false,
            filter: tab => tab.getAttribute("panel-id") == trueNextPanelId && !tab.pinned,
          });
          if (possibleCorrection) {
            correctPosition = possibleCorrection;
            break;
          } else {
            trueNextPanelIndex = (trueNextPanelIndex >= nativeTreeTabs.tabPanels.length) ? null : trueNextPanelIndex + 1;
            trueNextPanelId = (trueNextPanelIndex != null && nativeTreeTabs.tabPanels.length > trueNextPanelIndex) ? nativeTreeTabs.tabPanels[trueNextPanelIndex].id.toString() : null;
          }
        }

        if (correctPosition != null && correctPosition != getNextTab(aTab)) {
          // correction = true;
          skipNextMoveCheck(aTab);
          nativeTreeTabs.moveTabBefore(aTab, correctPosition);
          removeSkipNextMoveCheck(aTab);
          return true;
        }
      } else if ((possiblePinnedPanelTab == null || possiblePinnedPanelTab.length == 0) && previousPanelIndex != null && nextPanelIndex == null) {
        // No pinned tabs => MUST be after the previous tab panel
        // priority of Tab Panels order respect normal tabs before pinned tabs

        if (previousPanelIndex != aTabTabPanelIndex - 1) {
          nativeTreeTabs.movePanelObjectAfterAnother(aTabTabPanelIndex, previousPanelIndex, aTabPanelId, previousPanelId);
          return true;
        }
      }
      //Panel is in wrong order=> set the right index
      else if (nextPanelIndex == null && previousPanelIndex == null) {
        // Edge case: First tab in the strip(?), with no pinned tabs in its Panel
        // make sure its Panel moves/is the first in order
        if (aTabTabPanelIndex != 0) {
          nativeTreeTabs.movePanelObjectAfterAnother(aTabTabPanelIndex, null, aTabPanelId, null, true);
          return true;
        }
      } else if (previousPanelIndex != null && aTabTabPanelIndex < previousPanelIndex) {
        // Move panel after previous tab, Tab Panel
        // should recheck...... if missorder still exists?
        nativeTreeTabs.movePanelObjectAfterAnother(aTabTabPanelIndex, previousPanelIndex, aTabPanelId, previousPanelId);
      } else if (nextPanelIndex != null && aTabTabPanelIndex > nextPanelIndex) {
        // Move panel before next tab, Tab Panel
        // should recheck......
        // nativeTreeTabs.movePanelObjectBeforeAnother(aTabTabPanelIndex, nextPanelIndex, aTabPanelId, nextPanelId);
        let movedNext = correctTabLocationAccordingToPanelId(nextTab, nextPanelId, -1);
        if (movedNext == false) {
          movedNext = fixTabOrPanelPosition(nextTab, nextPanelId);
        }
        if (movedNext && !(previousStateNextPanelIndex === nextPanelIndex && previousStateNextTab === nextTab)) {
          fixTabOrPanelPosition(aTab, aTabPanelId, nextPanelIndex, nextTab);
        }
        return true;
      }
    }
  }

  function correctPinnedTabLocationAccordingToPanelId(aTab, aTabPanelId, dir = -1) {
    let correction = false;
    let getTabToCheck = (dir == 1) ? getNextTab : getPreviousTab;
    let tabTocheck = getTabToCheck.call(this, aTab);
    //no correction needed
    if (tabTocheck == null || (tabTocheck.pinned && tabTocheck.getAttribute("panel-id") == aTabPanelId)) {
      return correction;
    }

    let possiblePanelTab = window.gBrowser.tabContainer.findNextTab(aTab, {
      direction: dir,
      wrap: false,
      filter: tab => tab.getAttribute("panel-id") === aTabPanelId && tab.pinned,
    });
    if (possiblePanelTab) {
      let moveFunction = (dir == -1) ? nativeTreeTabs.moveTabAfter : nativeTreeTabs.moveTabBefore;
      correction = true;
      skipNextMoveCheck(aTab);
      moveFunction.call(this, aTab, possiblePanelTab);
      removeSkipNextMoveCheck(aTab);
    }
    if (correction === false) {
      let aTabTabPanelIndex = nativeTreeTabs.tabPanels.findIndex(x => x.id.toString() === aTabPanelId);
      correction = moveTabsAccordingToTheirPanelIndex(getTabToCheck(aTab), [aTab], aTabPanelId, aTabTabPanelIndex, dir);
    }
    return correction;
  }

  function moveTabsAccordingToTheirPanelIndex(previousTab, pinnedTabs, aTabTabPanelId, aTabTabPanelIndex, dir = -1) {
    let returnVal = false;
    if (isTab(previousTab) && previousTab.hasAttribute("panel-id")) {
      const previousTabTabPanelId = previousTab.getAttribute("panel-id");
      if (previousTabTabPanelId != aTabTabPanelId) {
        const previousPanelIndex = nativeTreeTabs.tabPanels.findIndex(x => x.id.toString() === previousTabTabPanelId);
        if (previousPanelIndex == null) {
          return returnVal;
        }
        const compare = (dir == -1) ? (aTabTabPanelIndex < previousPanelIndex) : (aTabTabPanelIndex > previousPanelIndex);
        if (compare) {
          let tabCheck = gBrowser.tabContainer.findNextTab(previousTab, {
            direction: dir,
            wrap: false,
            filter: tab => tab.getAttribute("panel-id") != previousTabTabPanelId,
          });
          if (tabCheck == null || !(returnVal = moveTabsAccordingToTheirPanelIndex(tabCheck, pinnedTabs, aTabTabPanelId, aTabTabPanelIndex, dir))) {
            pinnedTabs.forEach(function(cTab) {
              skipNextMoveCheck(cTab);
            }, this);
            if (dir == -1) {
              const moveBefore = (tabCheck == null) ? gBrowser.tabs[0] : getNextTab(tabCheck);
              gBrowser.moveTabsBefore(pinnedTabs, moveBefore);
            } else {
              let moveAfter = (tabCheck == null) ? gBrowser.tabs[gBrowser.tabs.length - 1] : getPreviousTab(tabCheck);
              gBrowser.moveTabsAfter(pinnedTabs, moveAfter);
            }
            pinnedTabs.forEach(function(cTab) {
              removeSkipNextMoveCheck(cTab);
            }, this);
            return true;
          }
        }
      }
    } else {
      let nextTab = getNextTab(pinnedTabs[pinnedTabs.length - 1]);
      if (nextTab && nextTab.globalPinned && !pinnedTabs[pinnedTabs.length - 1].globalPinned) {
        while (nextTab && nextTab.globalPinned) {
          // moved before globals?
          moveTabBeforeNormalPinnedTabs(nextTab);
          let previousNext = nextTab;
          nextTab = getNextTab(pinnedTabs[pinnedTabs.length - 1]);
          if (previousNext == nextTab) {
            nextTab = null;
            console.error("Correction move didn't happen, prevented infinity loop")
          }
        }
        if (nextTab == null) {
          return true;
        }
      }
      if (nextTab == null) {
        return returnVal;
      }
      const nextTabPanelId = nextTab.getAttribute("panel-id");
      if (nextTabPanelId != null && nextTabPanelId != aTabTabPanelId) {
        const nextPanelIndex = nativeTreeTabs.tabPanels.findIndex(x => x.id.toString() === nextTabPanelId);
        if (aTabTabPanelIndex > nextPanelIndex) {
          return moveTabsAccordingToTheirPanelIndex(nextTab, pinnedTabs, aTabTabPanelId, aTabTabPanelIndex, 1);
        }
      }
    }
    return returnVal;
  }

  /*==============================*/
  /*       General functions      */
  /*==============================*/

  function debugMsg(msg) {
    setTimeout(() => {
      if (nativeTreeTabs._debuggingMsg)
        console.log(msg);
    }, 100);
  }

  function getPrefBranch() {
    return Services.prefs.getBranch(null);
  }

  function setPref(prefName, value) {
    try {
      let prefBranch = getPrefBranch();
      if (typeof value == "string") {
        // if (gIsUTF8) {
        //   prefBranch.setStringPref(prefName, value);
        //   return;
        // }
        prefBranch.setStringPref(prefName, value);
      } else if (typeof value == "number") {
        prefBranch.setIntPref(prefName, value);
      } else if (typeof value == "boolean") {
        prefBranch.setBoolPref(prefName, value);
      }
    } catch (error) {
      console.error("pref", error);
    }
  }

  function getPref(prefName) {
    let prefBranch = getPrefBranch();
    switch (prefBranch.getPrefType(prefName)) {
      case prefBranch.PREF_STRING:
        // if (gIsUTF8) {
        //   return prefBranch.getStringPref(prefName);
        // }
        return prefBranch.getStringPref(prefName);
      case prefBranch.PREF_INT:
        return prefBranch.getIntPref(prefName);
      case prefBranch.PREF_BOOL:
        return prefBranch.getBoolPref(prefName);
      default:
        return null;
    }
  }

  function clearUserPref(prefName) {
    try {
      let prefBranch = getPrefBranch();
      prefBranch.clearUserPref(prefName);
    } catch (error) {
      console.error("pref", error);
    }
  }

  function tryToGetComputedStyle(element, property, defaultValue) {
    try {
      return parseInt(window.getComputedStyle(element).getPropertyValue(property), 10);
    } catch (error) {
      console.error(error);
      return defaultValue;
    }
  }

  function getClosest(element, searchFor) {
    if (element.nodeType !== 1) {
      //text element 
      element = element.parentNode;
    }
    return (element.closest == null) ? null : element.closest(searchFor);
  }

  function parseShortcut(str) {
    //input string (example: "Ctrl + Shift + A")
    // returns object, with modifiers values plus keycode 
    const keyToCode = new Map([["a", 65], ["A", 65], ["b", 66], ["B", 66], ["c", 67], ["C", 67], ["d", 68], ["D", 68], ["e", 69], ["E", 69], ["f", 70], ["F", 70], ["g", 71], ["G", 71], ["h", 72], ["H", 72], ["i", 73], ["I", 73], ["j", 74], ["J", 74], ["k", 75], ["K", 75], ["l", 76], ["L", 76], ["m", 77], ["M", 77], ["n", 78], ["N", 78], ["o", 79], ["O", 79], ["p", 80], ["P", 80], ["q", 81], ["Q", 81], ["r", 82], ["R", 82], ["s", 83], ["S", 83], ["t", 84], ["T", 84], ["u", 85], ["U", 85], ["v", 86], ["V", 86], ["w", 87], ["W", 87], ["x", 88], ["X", 88], ["y", 89], ["Y", 89], ["z", 90], ["Z", 90], ["0", 48], ["1", 49], ["2", 50], ["3", 51], ["4", 52], ["5", 53], ["6", 54], ["7", 55], ["8", 56], ["9", 57], [".", 190], [",", 188], [";", 59], ["'", 222], ["[", 219], ["]", 221], ["\\", 220], ["/", 191], ["`", 192], ["-", 173], ["=", 61], ["Enter", 13], ["Tab", 9], ["Backspace", 8], ["Delete", 46], ["Escape", 27], ["Space", 32], ["ArrowUp", 38], ["ArrowDown", 40], ["ArrowLeft", 37], ["ArrowRight", 39], ["F1", 112], ["F2", 113], ["F3", 114], ["F4", 115], ["F5", 116], ["F6", 117], ["F7", 118], ["F8", 119], ["F9", 120], ["F10", 121], ["F11", 122], ["F12", 123], ["Numpad0", 96], ["Numpad1", 97], ["Numpad2", 98], ["Numpad3", 99], ["Numpad4", 100], ["Numpad5", 101], ["Numpad6", 102], ["Numpad7", 103], ["Numpad8", 104], ["Numpad9", 105], ["NumpadDecimal", 110], ["NumpadDivide", 111], ["NumpadMultiply", 106], ["NumpadSubtract", 109], ["NumpadAdd", 107], ["NumpadEnter", 13]]);
    const parts = str.replaceAll(' ', '').split("+");
    let key = parts.pop();
    key = keyToCode.get(key);

    return {
      ctrl: parts.includes("Ctrl"),
      alt: parts.includes("Alt"),
      shift: parts.includes("Shift"),
      meta: parts.includes("Meta"),
      key: key
    };
  }

  function moveItemInTheArray(array, fromIndex, toIndex) {
    let element = array[fromIndex];
    array.splice(fromIndex, 1);
    array.splice(toIndex, 0, element);
  }

  function getNextAvailableId(array) {
    let id = (performance.now() + performance.timeOrigin).toFixed(3) * 1000;
    while (array.find(obj => obj.id.toString() === id.toString())) {
      id++;
    }
    return id.toString();
  }

  function setupDynamicWatcher(obj, key, action, args, thisContext) {
    if (thisContext == null) {
      thisContext = this;
    }
    if (typeof key !== 'string' || key.trim() === '') {
      console.error('Key name cannot be empty');
      return;
    }
    let lastValue = obj[key];
    // Already set?
    if (lastValue !== undefined) {
      action.call(thisContext, ...args);
      return;
    }
    let isWatching = true;
    const originalSet = Object.getOwnPropertyDescriptor(
      Object.getPrototypeOf(obj),
      key
    )?.set;
    // Override the setter on the real object (no proxy anywhere)
    Object.defineProperty(obj, key, {
      set(value) {
        if (value !== undefined) {
          lastValue = value;
          if (isWatching) {
            isWatching = false;
            action.call(thisContext, ...args);
          }
        } else if (originalSet) {
          originalSet.call(obj, value);
        }
      },
      get() {
        return lastValue;
      },
      enumerable: true,
      configurable: true,
    });
  }

  function runWithDelay(element, liveUpdate, delay, action, args = null) {
    if (element.onChangeTimerTimerStart == null) {
      clearTimeout(element.onChangeTimer);
      element.onChangeTimerTimerStart = Date.now();
      action.call(this, args);
    } else if ((Date.now() - element.onChangeTimerTimerStart > liveUpdate)) {
      clearTimeout(element.onChangeTimer);
      action.call(this, args);
      element.onChangeTimerTimerStart = Date.now();
    } else {
      clearTimeout(element.onChangeTimer);
      element.onChangeTimer = setTimeout(() => {
        element.onChangeTimerTimerStart = Date.now();
        action.call(this, args);
      }, delay);
    }
  }

  function cyrb53(str, seed) {
    // cyrb53 (c) 2018 bryc (github.com/bryc)
    let h1 = 0xdeadbeef ^ seed,
      h2 = 0x41c6ce57 ^ seed;
    for (let i = 0, ch; i < str.length; i++) {
      ch = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return 4294967296 * (2097151 & h2) + (h1 >>> 0);
  }

  /*==============================*/
  /*       Color functions        */
  /*==============================*/

  function randomInRange(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }

  function parseColor(color, context = document.documentElement) {
    const hex = resolveToHex(color, context);
    const hsl = hexToHsl(hex.slice(0, 7));
    return {
      hex,
      h: hsl.h,
      s: hsl.s,
      l: hsl.l,
    };
  }

  function hslToHex(h, s, l, a = 1) {
    s /= 100;
    l /= 100;
    const k = n => (n + h / 30) % 12;
    const sat = s * Math.min(l, 1 - l);
    const f = n =>
      l - sat * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
    const toHex = x =>
      Math.round(x * 255)
      .toString(16)
      .padStart(2, "0");
    const aa = Math.round(Math.max(0, Math.min(1, a)) * 255)
      .toString(16)
      .padStart(2, "0");
    return `#${toHex(f(0))}${toHex(f(8))}${toHex(f(4))}${aa}`;
  }

  function resolveToHex(color, context = document.documentElement) {
    if (!color || typeof color !== "string") return "#0a84ffcc";
    color = color.trim();
    // #RGB
    if (/^#[0-9a-f]{3}$/i.test(color)) {
      color =
        "#" +
        color[1] + color[1] +
        color[2] + color[2] +
        color[3] + color[3] +
        "ff";
      return color.toLowerCase();
    }
    // #RRGGBB
    if (/^#[0-9a-f]{6}$/i.test(color)) {
      return (color + "ff").toLowerCase();
    }
    // #RRGGBBAA
    if (/^#[0-9a-f]{8}$/i.test(color)) {
      return color.toLowerCase();
    }

    // add to dom and then extract the color
    let el = document.createElement("div");
    el.style.color = color;
    context.appendChild(el);
    const computed = getComputedStyle(el).color;
    el.remove();

    const match = computed.match(
      /rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)(?:[\s,/]+([\d.]+%?))?\s*\)/i
    );
    if (!match) return "#0a84ffcc";

    const toHex = n => Number(n).toString(16).padStart(2, "0");
    let a = 1;
    if (match[4] != null) {
      a = match[4].endsWith("%") ?
        parseFloat(match[4]) / 100 :
        parseFloat(match[4]);
      if (Number.isNaN(a)) a = 1;
    }
    const aa = Math.round(Math.max(0, Math.min(1, a)) * 255)
      .toString(16)
      .padStart(2, "0");
    return `#${toHex(match[1])}${toHex(match[2])}${toHex(match[3])}${aa}`;
  }

  function hexToHsl(hex) {
    hex = resolveToHex(hex).slice(1, 7);

    const r = parseInt(hex.substring(0, 2), 16) / 255;
    const g = parseInt(hex.substring(2, 4), 16) / 255;
    const b = parseInt(hex.substring(4, 6), 16) / 255;

    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    let h, s, l = (max + min) / 2;
    if (max === min) {
      h = s = 0;
    } else {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      switch (max) {
        case r:
          h = (g - b) / d + (g < b ? 6 : 0);
          break;
        case g:
          h = (b - r) / d + 2;
          break;
        case b:
          h = (r - g) / d + 4;
          break;
      }
      h /= 6;
    }
    return {
      h: Math.round(h * 360),
      s: Math.round(s * 100),
      l: Math.round(l * 100),
    };
  }

  function isDarkTheme() {
    const t = getPref("browser.theme.toolbar-theme");
    if (t === 0) return true;
    if (t === 1) return false;
    return window.matchMedia("(prefers-color-scheme: dark)").matches;
  }

  function alphaFromHex(hex) {
    hex = resolveToHex(hex);
    return parseInt(hex.slice(7, 9), 16) / 255;
  }

  function colorSimilarity(color1, color2) {
    const dh = Math.abs(color1.h - color2.h) % 360;
    const hueDiff = 100 - (Math.min(dh, 360 - dh) / 180 * 100);
    // try to normalize brightness
    const y1 = 0.143374 * Math.sin(0.0188233 * color1.h + 2.23863) + 0.862944;
    const y2 = 0.143374 * Math.sin(0.0188233 * color2.h + 2.23863) + 0.862944;

    const ds = 100 - Math.abs(color1.s - color2.s);
    const dl = 100 - Math.abs(y1 * color1.l - y1 * color2.l);
    const wH = 1,
      wS = 0.1,
      wL = 1;

    return Math.sqrt((wH * hueDiff) ** 2 + (wS * ds) ** 2 + (wL * dl) ** 2) /
      (Math.sqrt(wH ** 2 + wS ** 2 + wL ** 2));
  }

  /*==============================*/
  /*    Dom elements functions    */
  /*==============================*/

  function getNameFromInput(input, panel) {
    let name = input.value.trim();
    if (name && name != '') {
      panel.label = name;
    }
  }

  function closePopupAfter(popup) {
    if (popup == null) {
      return;
    }
    popup._stayOpen = false;
    popup.style.display = "none";
    setTimeout(() => {
      popup.style.display = "";
    }, 10);
  }

  function addInputListeners(input, enterAction, escapeAction, blurAction, closeOnEnter = true, popup = null) {

    input.addEventListener("keydown", (aEvent) => {
      if (aEvent.key === "Enter") {
        enterAction();
        if (closeOnEnter) {
          closePopupAfter(popup);
        }
      } else if (aEvent.key === "Escape") {
        escapeAction();
        closePopupAfter(popup);
      }
    });

    setTimeout(() => {
      input.focus();
      input.select();
      input.addEventListener("blur", () => {
        blurAction();
        closePopupAfter(popup);
      });
    }, 5);

  }

  function createInput(target, values) {

    let input = document.createElement("input");
    input.setAttribute("type", "text");
    input.setAttribute("value", values.value);
    input.setAttribute("placeholder", values.placeholder);
    input.style.background = "transparent";
    input.style.border = "none";
    input.style.width = values.width;
    input.style.minWidth = values.minWidth;
    input.style.minHeight = values.minHeight;
    input.style.textAlign = values.textAlign;
    input.style.fontSize = values.fontSize;
    input.style.color = values.color;
    input.style.padding = values.padding;
    input.style.outline = values.outline;

    if (values.replace) {
      target.parentNode.replaceChild(input, target);
    } else {
      target.parentNode.insertBefore(input, target);
    }
    input.focus();
    input.select();

    return input;
  }

  function switchPanelOnScrollToggle(enable) {
    let tabPanelGroup = document.getElementById("tab-panels-group");
    if (tabPanelGroup == null) {
      return;
    }
    if (enable) {
      tabPanelGroup.addEventListener("wheel", nativeTreeTabs.switchPanelOnScroll, true);
    } else {
      tabPanelGroup.removeEventListener("wheel", nativeTreeTabs.switchPanelOnScroll, true);
    }
  }

  function panelHeaderRename() {
    let tabPanelName = document.querySelector('#tab-panels-name');
    if (!tabPanelName) {
      return;
    }
    let panel = window.nativeTreeTabs.selectedPanel;
    let prvWidth = tryToGetComputedStyle(tabPanelName, "width", 200);
    let replace, value, placeholder, width, minWidth, minHeight, textAlign, fontSize, color, padding
    let input = createInput(tabPanelName, {
      replace: true,
      value: panel.label,
      placeholder: '',
      width: prvWidth,
      minWidth: "50%",
      minHeight: null,
      textAlign: null,
      fontSize: null,
      color: null,
      padding: null,
      outline: "none!important"
    });

    let clearOnClick = function(aEvent) {
      if (aEvent.target.closest("input") == null || aEvent.target.closest("input") !== input) {
        finishEdit();
      }
    }

    document.addEventListener("mousedown", clearOnClick);

    let closeOnEnter;
    addInputListeners(input, finishEdit, replaceInputWithNew, finishEdit, closeOnEnter = true);

    function replaceInputWithNew() {

      document.removeEventListener("mousedown", clearOnClick);

      if (window.nativeTreeTabs.selectedPanel === panel) {
        tabPanelName.innerText = panel.label;
      } else {
        tabPanelName.innerText = window.nativeTreeTabs.selectedPanel.label;
      }

      let tabContextMenupopup = document.getElementById("tab-context-panel-actions");
      let p = tabContextMenupopup.querySelector("#moveTo-panel-" + panel.id.toString());

      if (p) {
        p.setAttribute("label", "" + panel.label);
      }

      input.parentNode.replaceChild(tabPanelName, input);
      updateCountInMenu(panel);
      window.nativeTreeTabs.replaceTabsPanelLabel(panel);
    }

    function finishEdit() {
      getNameFromInput(input, panel)
      replaceInputWithNew();
    }

  }

  function menuItemPanelRename(target, panel) {
    // let id = getClosest(target,"menuitem").getAttribute("panel-id").toString();
    // let panel = nativeTreeTabs.tabPanels.find(x => x.id.toString() == id);
    let popupView = document.getElementById('tab-panels-menupopup-view');
    //Disallow two renames at the same time
    if (popupView.querySelector("input")) {
      return;
    }
    let menupopup = document.getElementById('tab-panels-menupopup');
    menupopup._stayOpen = true;
    let prvWidth = tryToGetComputedStyle(target, "width", 200);
    let input = createInput(target, {
      replace: false,
      value: panel.label,
      placeholder: '',
      width: prvWidth,
      minWidth: null,
      minHeight: "25px",
      textAlign: "center",
      fontSize: "13px",
      color: null,
      padding: "4px",
      outline: null
    });
    target.style.display = "none";

    let clearOnClick = function(aEvent) {
      if (aEvent.target.closest("input") == null || aEvent.target.closest("input") !== input) {
        finishEdit();
      }
    }

    document.addEventListener("mousedown", clearOnClick);

    let closeOnEnter;
    addInputListeners(input, finishEdit, replaceInputWithNew, escapeKey, closeOnEnter = false, menupopup, );

    function replaceInputWithNew() {
      document.removeEventListener("mousedown", clearOnClick);
      target.label = panel.label;
      target.style.display = "";
      let tabContextMenupopup = document.getElementById("tab-context-panel-actions");
      let p = tabContextMenupopup.querySelector("#moveTo-panel-" + panel.id.toString());
      if (p) {
        p.setAttribute("label", "" + panel.label);
      }
      input.parentNode.removeChild(input);
      if (window.nativeTreeTabs.selectedPanel === panel) {
        let tabPanelName = document.querySelector('#tab-panels-name');
        if (tabPanelName != null) {
          tabPanelName.innerText = panel.label;
        }
      }
      updateCountInMenu(panel);
      window.nativeTreeTabs.replaceTabsPanelLabel(panel);
    }

    function escapeKey() {
      document.removeEventListener("mousedown", clearOnClick);
      target.style.display = "";
      input.parentNode.removeChild(input);
    }

    function finishEdit() {
      getNameFromInput(input, panel)
      replaceInputWithNew();
    }

  }

  function menuItemClick(aEvent, panel, target) {
    let button = aEvent.button;
    if (button != 0) {
      return;
    }
    nativeTreeTabs.tabPanelShow(panel);
  }

  function makePopupStayOpen(popup, action) {
    if (!popup) {
      return;
    }
    popup.addEventListener("popuphiding", function(aEvent) {
      if (action) {
        action();
      }
      if (popup._stayOpen) {
        aEvent.preventDefault();
        aEvent.stopImmediatePropagation();
        popup._stayOpen = false;
        return false;
      }
    }, true);
  }

  function addNewPanelInput(aEvent, menupopup) {
    //Disallow adding new when renaming
    let popupView = document.getElementById('tab-panels-menupopup-view');
    if (popupView.querySelector("input")) {
      return;
    }
    menupopup._stayOpen = true;
    let addNewButon = menupopup.querySelector(".add-panel-button");
    let input = createInput(addNewButon, {
      replace: false,
      value: '',
      placeholder: "Enter name...",
      width: null,
      minWidth: null,
      minHeight: "25px",
      textAlign: "center",
      fontSize: null,
      color: "var(--toolbox-textcolor, var(--toolbox-text-color))",
      padding: "4px",
      outline: null
    });

    let clearOnClick = function(aEvent) {
      if (aEvent.target.closest("input") == null || aEvent.target.closest("input") !== input) {
        finishEdit();
        closePopupAfter(menupopup);
      }
    }
    document.addEventListener("mousedown", clearOnClick);

    let closeOnEnter;

    addInputListeners(input, finishEdit, () => {
      input.parentNode.removeChild(input)
    }, lostFocus, closeOnEnter = true, menupopup);

    function lostFocus() {
      document.removeEventListener("mousedown", clearOnClick);
      let name = input.value.trim();
      if (!name) {
        input.parentNode.removeChild(input);
        return;
      }
      input.parentNode.removeChild(input);
      window.nativeTreeTabs.tabPanelOpen(null, name)
    }

    function finishEdit() {
      document.removeEventListener("mousedown", clearOnClick);
      let name = input.value.trim();
      if (name === "") {
        name = null;
      }
      input.parentNode.removeChild(input);
      let newPanel = window.nativeTreeTabs.tabPanelOpen(null, name);
      //add a pref to not show popup?
      nativeTreeTabs.setIconAndColorPopup.initPanelWithIcon(newPanel);
    }

  }

  function addNewPanelInMenu(panel, checkIt = false) {
    if (panel == null) {
      return;
    }
    let menuitem = document.createXULElement('menuitem');
    menuitem.setAttribute('panel-id', panel.id);
    menuitem.setAttribute('label', panel.label);
    menuitem.setAttribute('type', 'radio');
    menuitem.setAttribute("draggable", "true");

    let panelContext = document.getElementById('tab-panels-contextmenu');
    menuitem.addEventListener("auxclick", (aEvent) => {
      panelContext.contextElement = menuitem;
      panelContext.panel = panel;
      panelContext.openPopupAtScreen(aEvent.screenX, aEvent.screenY, false, aEvent)
    });

    let menupopup = document.getElementById('tab-panels-menupopup-view');
    let tabContextMenupopup = document.getElementById("tab-context-panel-actions");
    let contextItem = addMenuItem(tabContextMenupopup, "" + panel.label, (aTab, aEvent) => {
      let forceShow = (aEvent.ctrlKey) ? true : false;
      let tabs = (multiSelected(TabContextMenu.contextTab)) ?
        gBrowser.selectedTabs : [TabContextMenu.contextTab];
      window.nativeTreeTabs.moveTabsToPanel(tabs, panel, forceShow);
    }, false, "moveTo-panel-" + panel.id.toString());

    if (menupopup) {
      menupopup.appendChild(menuitem);
      if (checkIt) {
        menuitem.setAttribute("checked", "");
      }
      updateCountInMenu(panel);
    }
  }

  function updateCountInMenu(panel, menupopup = null, updateIcon = false) {
    if (panel == null) {
      return;
    }
    if (menupopup == null)
      menupopup = document.getElementById('tab-panels-menupopup-view');
    if (menupopup != null) {
      let menuitem = menupopup.querySelector('[panel-id="' + panel.id + '"]');
      if (menuitem != null) {
        let string = panel.label;
        if (string.length > 30) {
          string = string.substring(0, 30) + "...";
        }
        menuitem.setAttribute('label', string + " (" + panel.count + ")");
        menuitem.setAttribute('title', panel.label);
        if (updateIcon) {
          if (panel.icon != null) {
            menuitem.setAttribute('nonDefaultIcon', "");
            menuitem.style.setProperty('background-image', `url("chrome://browser/content/profiles/assets/48_${panel.icon}.svg")`);
            menuitem.style.setProperty('stroke', panel.iconColor);
          } else if (menuitem.hasAttribute('nonDefaultIcon')) {
            menuitem.removeAttribute('nonDefaultIcon');
            menuitem.style.removeProperty('stroke');
            menuitem.style.removeProperty('background-image');
          }
        }
      }
    }
  }

  function removePanelFromMenu(panelId) {
    panelId = panelId.toString();
    let menupopup = document.getElementById('tab-panels-menupopup-view');
    if (menupopup == null) {
      return;
    }
    let menuitem = menupopup.querySelector('[panel-id="' + panelId + '"]');
    if (menuitem) {
      menupopup.removeChild(menuitem);
    }
    let tabContextMenupopup = document.getElementById("tab-context-panel-actions");
    if (tabContextMenupopup != null) {
      //Timeout exists so context item which removes itself won't get stuck
      setTimeout(() => {
        let p = tabContextMenupopup.querySelector("#moveTo-panel-" + panelId);
        if (p) {
          try {
            tabContextMenupopup.removeChild(p);
          } catch (error) {
            console.error(error);
          }
        }
      }, 10);
    }
  }

  function findPanelInMenu(panel) {
    let menupopup = document.getElementById('tab-panels-menupopup-view');
    if (menupopup != null) {
      let menuitem = menupopup.querySelector('[panel-id="' + panel.id.toString() + '"]');
      if (menuitem) {
        return true;
      }
    }
    return false;
  }

  function checkPanelInMenu(panel) {
    if (panel == null) {
      return;
    }
    let menupopup = document.getElementById('tab-panels-menupopup-view');
    if (menupopup != null) {
      let menuitem = menupopup.querySelector('[panel-id="' + panel.id.toString() + '"]');
      if (menuitem) {
        menuitem.setAttribute("checked", "");
      }
    }
    let tabPanelName = document.querySelector('#tab-panels-name');
    if (tabPanelName != null) {
      tabPanelName.innerText = panel.label;
    }
    let tabContextMenupopup = document.getElementById("tab-context-panel-actions");
    if (tabContextMenupopup == null) {
      return;
    }
    let p = tabContextMenupopup.querySelector("#moveTo-panel-" + panel.id.toString());
    for (let i = 0, len = tabContextMenupopup.childElementCount; i < len; ++i) {
      tabContextMenupopup.children[i].disabled = false;
    }
    if (p) {
      p.disabled = true;
    }
    let menuitem = menupopup.querySelector('[panel-id="' + panel.id.toString() + '"]');
  }

  function addMenuItem(parentPopup, label, action, isToggle = false, id = null) {
    let item = document.createXULElement("menuitem");
    item.setAttribute("label", label);
    if (id != null) {
      item.setAttribute("id", id);
    }
    // item.setAttribute("accesskey", accesskey);
    if (isToggle) {
      item.setAttribute("type", "checkbox");
    }
    item.addEventListener("command", (aEvent) => {
      let aTab = TabContextMenu.contextTab || gBrowser.selectedTab;
      if (aTab) {
        aEvent.stopPropagation();
        aEvent.preventDefault();
        action(aTab, aEvent);
      }
    });
    parentPopup.appendChild(item);
    return item;
  }

  function addItemToTabContextMenu(id, label, accesskey, context_position, classicSector, classicPosition, altSector, altPosition, tabContextMenu = null) {

    if (tabContextMenu == null) {
      tabContextMenu = document.getElementById("tabContextMenu");
    }

    if (!tabContextMenu) {
      return;
    }

    let item = document.createXULElement("menuitem");
    item.setAttribute("id", id);
    item.setAttribute("label", label);
    item.setAttribute("accesskey", accesskey);
    item.setAttribute("custom-context-item", "");

    if (context_position != null) {
      context_position.after(item);
    } else {
      return;
    }
    //Insert in correct position
    try {
      if (TabContextMenu.MENU_SECTIONS) {
        if (!TabContextMenu.MENU_SECTIONS.classic.tabContextMenu[classicSector].items.includes(("#" + item.id)))
          TabContextMenu.MENU_SECTIONS.classic.tabContextMenu[classicSector].items.splice(classicPosition, 0, ("#" + item.id));
        if (!TabContextMenu.MENU_SECTIONS.altstructure.tabContextMenu[altSector].items.includes(("#" + item.id)))
          TabContextMenu.MENU_SECTIONS.altstructure.tabContextMenu[altSector].items.splice(altPosition, 0, ("#" + item.id));
      }
    } catch (error) {
      console.error(error);
    }
    return item;
  }

  function addglobalPinnedTabs() {

    let elementsCreated = [];

    let globalPinContext = addItemToTabContextMenu("context_globalPinTab", "Global Pin", "i", document.getElementById("context_pinTab"), 1, 3, 1, 0);
    let unGlobalPinContext = addItemToTabContextMenu("context_unGlobalPinTab", "Set as Normal Pinned", "n", document.getElementById("context_pinTab"), 1, 3, 1, 0);

    if (globalPinContext == null || unGlobalPinContext == null) {
      return;
    }

    elementsCreated.push(globalPinContext);
    elementsCreated.push(unGlobalPinContext);

    function updateTabContextMenu(aEvent) {
      if (aEvent.target !== tabContextMenu) return;
      let contextTab = TabContextMenu.contextTab;

      const globalPinned = (TabContextMenu.contextTabs != null && TabContextMenu.contextTabs.find(t => t.globalPinned)) || contextTab.globalPinned;
      const nonPinned = (TabContextMenu.contextTabs != null && TabContextMenu.contextTabs.find(t => !t.pinned)) || !contextTab.pinned;
      const onlyGlobal = (TabContextMenu.contextTabs != null && TabContextMenu.contextTabs.find(t => !t.globalPinned));

      // context option only on already pinned?
      // tabContextMenu.querySelector("#context_globalPinTab").hidden = nonPinned || globalPinned;
      tabContextMenu.querySelector("#context_globalPinTab").hidden = globalPinned;
      tabContextMenu.querySelector("#context_unGlobalPinTab").hidden = !globalPinned;

      const ids = ["#moveTopanel-tab-submenu", "#context_moveTabToGroup", "#context_moveTabToSplitView", "#context_duplicateTab", "#context_closeTabOptions"]
      ids.forEach((itemId) => {
        const item = tabContextMenu.querySelector(itemId);
        item.hidden = !onlyGlobal;
      });

      const allowClose = (nativeTreeTabs.globalTabsClose.value == 3 || nativeTreeTabs.globalTabsClose.value == 2) ? false : !onlyGlobal;
      const closeOption = tabContextMenu.querySelector("#context_closeTab");

      closeOption.hidden = allowClose;
    }

    tabContextMenu.addEventListener("popupshowing", updateTabContextMenu);

    let originalRemove = globalPinContext.remove;

    globalPinContext.remove = function() {
      tabContextMenu.removeEventListener("popupshowing", updateTabContextMenu);
      return originalRemove.apply(this, arguments);
    }

    globalPinContext.addEventListener("click", (aEvent) => {
      let contextTabs = TabContextMenu.contextTabs;
      contextTabs.forEach((t) => {
        globalPinTab(t)
      });
    });

    unGlobalPinContext.addEventListener("click", (aEvent) => {
      let contextTabs = TabContextMenu.contextTabs;
      contextTabs.forEach((t) => {
        unGlobalPinTab(t)
      });
    });
    return elementsCreated;
  }

/************************************************************/
/*************    Extra Features segment        *************/
/************************************************************/

  function nestTabs(label) {
    // Context tab (tab right clicked) 
    let contextTab = nativeTreeTabs.contextTab;
    // The tabs that will be nested
    let tabs = nativeTreeTabs.contextTabs;
    let multi = (tabs.length > 1) ? true : false;
    let contextTabRoot = getRootTab(contextTab);
    let ancestorRoot = contextTabRoot;

    while (ancestorRoot && tabs.includes(ancestorRoot)) {
      //check if a tab to be nested, which is ancestor (root of root..)
      // exists => if so set it as the nest insertion index 
      contextTabRoot = ancestorRoot;
      ancestorRoot = getRootTab(ancestorRoot);
    }
    // The depth level of the nest tab
    // will be the level of the tab
    // where it will be inserted
    let nestDepth;
    // insertion position
    let tabIndex;

    if (contextTabRoot && tabs.includes(contextTabRoot)) {
      // context tab ancestor exists
      // set it as new insertion position
      tabIndex = contextTabRoot;
      nestDepth = getTreeDepth(contextTabRoot);
    } else {
      // No ancestor tab to be nested exist
      // use context tab index as nest position
      tabIndex = contextTab;
      nestDepth = getTreeDepth(contextTab);
    }

    //Create nest tab
    let nestTab = window.gBrowser.addTab(
      "chrome://global/skin/global.css", {
        tabIndex: getPosition(tabIndex),
        triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal(),
      }
    );

    if (!nestTab) {
      throw new Error("Could not open new tab.");
    }

    // Insert in to the correct position
    gBrowser.moveTabBefore(nestTab, tabIndex)
    // Set its tree depth the same as the
    // the tab which was there
    setTreeDepth(nestTab, nestDepth);
    // Name (will also be set in the TabOpen event)
    setTimeout(() => {
      nestTab.label = label;
    }, 20);

    setCustomTabValue(nestTab, "nestTab", label.toString());

    // Tabs that will be direct children
    // (depth level == Nest tab depth level + 1)
    let tabsToMove = [];

    tabs.forEach(function(aTab) {
      // tabs are in top down order by default
      // so a top down traverse will mark the root tabs
      // the trees under them will move later
      if (aTab.splitview) {
        aTab = aTab.splitview;
      }

      if (aTab.hasAttribute("moving-to-nest")) {
        // tab alreday marked? It was inside a tree
        //  of a root tab => not a direct child
        // will be moved with the whole tree of its 
        // direct nest child ancestor later
        return;
      }
      // the first tab of tabs are array is always a root
      // guaranteed the smallest tab index 
      tabsToMove.push(aTab);
      // mark tabs
      aTab.setAttribute("moving-to-nest", "true");
      let aTabDepth = getTreeDepth(aTab);
      let nextTab = getNextTab(aTab);
      while (nextTab) {
        //mark the tree under the root to avoid picking them
        let nextTabDepth = getTreeDepth(nextTab);
        if (nextTabDepth != null && nextTabDepth <= aTabDepth) {
          break;
        }
        nextTab.setAttribute("moving-to-nest", "true");
        nextTab = getNextTab(nextTab);
      }
    });

    // direct children of the nest tab
    // reverse to preserve tab order
    tabsToMove.reverse().forEach(function(aTab) {
      let aTabDepth = getTreeDepth(aTab);
      let nextTab = getNextTab(aTab);
      let nextTabDepth = (nextTab) ? getTreeDepth(nextTab) : null;
      // Cut the tree under them
      // no need to use skip move check this way
      // (the move would auto move the children)
      if (nextTabDepth && nextTabDepth > aTabDepth) {
        setTreeDepth(nextTab, 0);
      }
      let prevPosition = getPosition(aTab);
      // move it as first child under the nest tab
      gBrowser.moveTabAfter(aTab, nestTab);
      setTreeDepth(aTab, nestDepth + 1);
      // Opener set might fail cause the nest tab
      // might to have finished initializing
      // (observer is used later for this)
      setOpener(aTab, nestTab);

      // Restore the child depth
      // removeSkipNextMoveCheck(aTab);
      if (nextTabDepth && nextTabDepth > aTabDepth) {
        setTreeDepth(nextTab, nextTabDepth);
      }
      //move the tree under them too
      nativeTreeTabs.updateChildrenFromIndex(aTab, prevPosition, getPosition(aTab), aTabDepth, false, true);
    });

    // Remove the temp attributes  
    tabs.forEach(function(aTab) {
      if (aTab.splitview) {
        aTab = aTab.splitview;
      }
      if (!aTab.hasAttribute("moving-to-nest"))
        return;
      aTab.removeAttribute("moving-to-nest");
      let aTabDepth = getTreeDepth(aTab);
      let nextTab = getNextTab(aTab);
      while (nextTab) {
        let nextTabDepth = getTreeDepth(nextTab);
        if (nextTabDepth != null && nextTabDepth <= aTabDepth) {
          break;
        }
        nextTab.removeAttribute("moving-to-nest");
        nextTab = getNextTab(nextTab);
      }
    });

    let setNestAsOpener = function() {
      tabsToMove.forEach(function(aTab) {
        setOpener(aTab, nestTab);
      });
    }
    // Make sure the nest tab was initialized with an id
    // then set it as the opener of the direct children 
    window.nativeTreeTabs.observeTab(nestTab, ["tree-id"], setNestAsOpener);

    // Clean multiselected tabs
    if (tabs.includes(window.gBrowser.selectedTab)) {
      window.gBrowser.selectedTabs = window.gBrowser.selectedTab;
    }
    gBrowser.clearMultiSelectedTabs();
  }

  function addNestTabsInTabContextMenu() {
    let elementsCreated = [];
    //Create popup
    function createMiniPopup(id, label, doneAction) {
      let popup = document.createXULElement("panel");
      popup.id = id;

      let menuMainDiv = document.createElement('div');
      menuMainDiv.style.display = "flex";
      menuMainDiv.style.flexFlow = "column";
      menuMainDiv.style.alignItems = "center";

      popup.appendChild(menuMainDiv);

      let title = document.createXULElement("menuitem");
      title.setAttribute("label", label);
      title.setAttribute("class", "miniPopup-title");
      title.style.fontWeight = "600";
      title.style.fontSize = "15px";
      menuMainDiv.appendChild(title);

      let inputItem = document.createXULElement("hbox");
      inputItem.setAttribute("align", "center");
      inputItem.style.padding = "8px 12px";

      let textbox = document.createElement("input");
      textbox.type = "text";
      textbox.setAttribute("flex", "1");
      textbox.setAttribute("placeholder", "Enter name...");
      textbox.style.minWidth = "200px";
      textbox.style.textAlign = "center";
      inputItem.appendChild(textbox);
      menuMainDiv.appendChild(inputItem);

      let buttonBox = document.createXULElement("hbox");
      buttonBox.setAttribute("pack", "center");
      buttonBox.style.padding = "8px 0 12px";

      let doneButton = document.createXULElement("button");
      doneButton.setAttribute("label", "Done");
      doneButton.style.minWidth = "90px";
      doneButton.style.minHeight = "30px";

      let cancelButton = document.createXULElement("button");
      cancelButton.setAttribute("label", "Cancel");
      cancelButton.style.minWidth = "90px";
      doneButton.style.minHeight = "30px";

      buttonBox.appendChild(doneButton);
      buttonBox.appendChild(cancelButton);
      menuMainDiv.appendChild(buttonBox);

      function handleDone() {
        let value = textbox.value.trim();
        if (value) {
          doneAction(value);
          popup.hidePopup();
        }
      }

      function handleCancel() {
        popup.hidePopup();
      }

      doneButton.addEventListener("command", handleDone);
      cancelButton.addEventListener("command", handleCancel);

      textbox.addEventListener("keypress", (aEvent) => {
        if (aEvent.key === "Enter") handleDone();
        if (aEvent.key === "Escape") handleCancel();
      });

      return popup;
    }

    function renameNest(label) {
      let nestTab = nativeTreeTabs.contextTab;
      setTimeout(() => {
        nestTab.label = label;
      }, 20);
      let nestLabel = nestTab.querySelector("[nestLabel]");
      if (nestLabel) {
        nestLabel.textContent = label;
      }
      nestTab.setAttribute("nestTab", label.toString());
      setCustomTabValue(nestTab, "nestTab", label.toString());
    }

    let mainPopupSet = document.getElementById('mainPopupSet');
    if (!mainPopupSet) return;

    let menupopup = createMiniPopup("new-root-popup", "Nest Tabs", nestTabs);
    let renameNestMenupopup = createMiniPopup("rename-nest-menupopup", "Rename label", renameNest);

    mainPopupSet.appendChild(menupopup);
    mainPopupSet.appendChild(renameNestMenupopup);
    elementsCreated.push(menupopup);
    elementsCreated.push(renameNestMenupopup);

    let tabContextMenu = document.getElementById("tabContextMenu");
    if (!tabContextMenu) return;

    //Nest option
    let nestContext = document.createXULElement("menuitem");
    nestContext.setAttribute("id", "nest-tabs-contextmenu");
    nestContext.setAttribute("label", "Nest tabs");
    nestContext.setAttribute("accesskey", "n");
    nestContext.setAttribute("custom-context-item", "");

    //Insert in correct position
    let context_position = (getPref("browser.tabs.contextmenu.altstructure.enabled") == true) ?
      document.getElementById("context_moveTabToSplitView").previousSibling :
      document.getElementById("moveTopanel-tab-submenu");
    if (context_position) {
      context_position.after(nestContext);
    }
    elementsCreated.push(nestContext);
    try {
      if (TabContextMenu.MENU_SECTIONS) {
        if (!TabContextMenu.MENU_SECTIONS.classic.tabContextMenu[0].items.includes(("#" + nestContext.id)))
          TabContextMenu.MENU_SECTIONS.classic.tabContextMenu[0].items.splice(3, 0, ("#" + nestContext.id));
        if (!TabContextMenu.MENU_SECTIONS.altstructure.tabContextMenu[2].items.includes(("#" + nestContext.id)))
          TabContextMenu.MENU_SECTIONS.altstructure.tabContextMenu[2].items.splice(0, 0, ("#" + nestContext.id));
      }
    } catch (error) {
      console.error(error);
    }

    //Set Color option
    let setColorNestContext = document.createXULElement("menuitem");
    setColorNestContext.setAttribute("id", "setColor-nest-contextmenu");
    setColorNestContext.setAttribute("label", "Change Color");
    setColorNestContext.setAttribute("accesskey", "C");
    setColorNestContext.setAttribute("custom-context-item", "");
    try {
      if (TabContextMenu.MENU_SECTIONS) {
        if (!TabContextMenu.MENU_SECTIONS.classic.tabContextMenu[0].items.includes(("#" + setColorNestContext.id)))
          TabContextMenu.MENU_SECTIONS.classic.tabContextMenu[0].items.unshift("#" + setColorNestContext.id);
        if (!TabContextMenu.MENU_SECTIONS.altstructure.tabContextMenu[0].items.includes(("#" + setColorNestContext.id)))
          TabContextMenu.MENU_SECTIONS.altstructure.tabContextMenu[0].items.unshift("#" + setColorNestContext.id);
      }
    } catch (error) {
      console.error(error);
    }

    //Set Color option for normal Tabs
    let setColorTabContext = document.createXULElement("menuitem");
    setColorTabContext.setAttribute("id", "setColor-tab-contextmenu");
    setColorTabContext.setAttribute("label", "Change Color");
    setColorTabContext.setAttribute("accesskey", "C");
    setColorTabContext.setAttribute("custom-context-item", "");

    try {
      if (TabContextMenu.MENU_SECTIONS) {
        if (!TabContextMenu.MENU_SECTIONS.classic.tabContextMenu[3].items.includes(("#" + setColorTabContext.id)))
          TabContextMenu.MENU_SECTIONS.classic.tabContextMenu[3].items.splice(2, 0, ("#" + setColorTabContext.id));
        if (!TabContextMenu.MENU_SECTIONS.altstructure.tabContextMenu[3].items.includes(("#" + setColorTabContext.id)))
          TabContextMenu.MENU_SECTIONS.altstructure.tabContextMenu[3].items.splice(2, 0, ("#" + setColorTabContext.id));
      }
    } catch (error) {
      console.error(error);
    }

    //Set Icon option
    let setIconNestContext = document.createXULElement("menuitem");
    setIconNestContext.setAttribute("id", "setIcon-nest-contextmenu");
    setIconNestContext.setAttribute("label", "Set Icon");
    setIconNestContext.setAttribute("accesskey", "I");
    setIconNestContext.setAttribute("custom-context-item", "");
    try {
      if (TabContextMenu.MENU_SECTIONS) {
        if (!TabContextMenu.MENU_SECTIONS.classic.tabContextMenu[0].items.includes(("#" + setIconNestContext.id)))
          TabContextMenu.MENU_SECTIONS.classic.tabContextMenu[0].items.unshift("#" + setIconNestContext.id);
        if (!TabContextMenu.MENU_SECTIONS.altstructure.tabContextMenu[0].items.includes(("#" + setIconNestContext.id)))
          TabContextMenu.MENU_SECTIONS.altstructure.tabContextMenu[0].items.unshift("#" + setIconNestContext.id);
      }
    } catch (error) {
      console.error(error);
    }

    //Rename option
    let renameNestContext = document.createXULElement("menuitem");
    renameNestContext.setAttribute("id", "rename-nest-contextmenu");
    renameNestContext.setAttribute("label", "Rename");
    renameNestContext.setAttribute("accesskey", "R");
    renameNestContext.setAttribute("custom-context-item", "");
    try {
      if (TabContextMenu.MENU_SECTIONS) {
        if (!TabContextMenu.MENU_SECTIONS.classic.tabContextMenu[0].items.includes(("#" + renameNestContext.id)))
          TabContextMenu.MENU_SECTIONS.classic.tabContextMenu[0].items.unshift("#" + renameNestContext.id);
        if (!TabContextMenu.MENU_SECTIONS.altstructure.tabContextMenu[0].items.includes(("#" + renameNestContext.id)))
          TabContextMenu.MENU_SECTIONS.altstructure.tabContextMenu[0].items.unshift("#" + renameNestContext.id);
      }
    } catch (error) {
      console.error(error);
    }

    //Insert first
    tabContextMenu.prepend(setColorNestContext);
    elementsCreated.push(setColorNestContext);
    tabContextMenu.prepend(setIconNestContext);
    elementsCreated.push(setIconNestContext);
    tabContextMenu.prepend(renameNestContext);
    elementsCreated.push(renameNestContext);
    elementsCreated.push(setColorTabContext);
    tabContextMenu.prepend(setColorTabContext);

    function updateTabContextMenu(aEvent) {
      if (aEvent.target !== tabContextMenu) return;
      let contextTab = TabContextMenu.contextTab;
      const tabContextMenuDom = document.getElementById("tabContextMenu");

      if (contextTab.hasAttribute("nestTab")) {
        tabContextMenuDom.setAttribute("nestTab", "");
        return;
      } else {
        tabContextMenuDom.removeAttribute("nestTab", "");

        let colorTab = tabContextMenu.querySelector("#setColor-tab-contextmenu");
        colorTab.hidden = !nativeTreeTabs.addColorTabContext.value;
      }
      const anyPinned = TabContextMenu.contextTabs.find(t => t.pinned) || contextTab.pinned;
      tabContextMenu.querySelector("#nest-tabs-contextmenu").hidden = anyPinned;
      let multiple = (multiSelected(contextTab)) ?
        true : false;
      if (!multiple && moveChildren) {
        let nextTab = getNextTab(contextTab);
        if (nextTab && getTreeDepth(nextTab) > getTreeDepth(contextTab)) {
          multiple = true;
        }
      }
      let miniPopupTitle = menupopup.querySelector(".miniPopup-title")
      if (multiple) {
        nestContext.setAttribute("label", "Nest Tabs");
        if (miniPopupTitle != null)
          menupopup.querySelector(".miniPopup-title").label = "Nest Tabs";
      } else {
        nestContext.setAttribute("label", "Nest Tab");
        if (miniPopupTitle != null)
          menupopup.querySelector(".miniPopup-title").label = "Nest Tab";
      }
    }
    tabContextMenu.addEventListener("popupshowing", updateTabContextMenu);
    let originalNestContextRemove = nestContext.remove;
    nestContext.remove = function() {
      tabContextMenu.removeEventListener("popupshowing", updateTabContextMenu);
      return originalNestContextRemove.apply(this, arguments);
    }

    nestContext.addEventListener("click", (aEvent) => {
      let contextTabs = TabContextMenu.contextTabs;
      let contextTab = TabContextMenu.contextTab;

      nativeTreeTabs.contextTab = contextTab;
      nativeTreeTabs.contextTabs = contextTabs;

      menupopup.openPopup(contextTab, "before_start", 25, 100, false, false);
      makePopupStayOpen(menupopup, null);
      let textbox = menupopup.querySelector("input");
      setTimeout(() => {
        textbox.value = contextTab.label;
        textbox.focus();
        textbox.select();
      }, 50);
    });

    setIconNestContext.addEventListener("click", (aEvent) => {
      let contextTab = TabContextMenu.contextTab;
      nativeTreeTabs.contextTab = contextTab;
      nativeTreeTabs.setIconAndColorPopup.openIconAndColorSelector(contextTab, "NestTab", contextTab);
    });

    setColorNestContext.addEventListener("click", (aEvent) => {
      let contextTab = TabContextMenu.contextTab;
      nativeTreeTabs.contextTab = contextTab;
      nativeTreeTabs.setIconAndColorPopup.openIconAndColorSelector(contextTab, "NestTabColor", contextTab);
    });

    setColorTabContext.addEventListener("click", (aEvent) => {
      let contextTab = TabContextMenu.contextTab;
      nativeTreeTabs.contextTab = contextTab;
      nativeTreeTabs.setIconAndColorPopup.openIconAndColorSelector(contextTab, "NestTabColor", contextTab);
    });

    renameNestContext.addEventListener("click", (aEvent) => {
      let contextTab = TabContextMenu.contextTab;
      nativeTreeTabs.contextTab = contextTab;
      renameNestMenupopup.openPopup(contextTab, "before_start", 25, 100, false, false);
      makePopupStayOpen(renameNestMenupopup, null);
      let textbox = renameNestMenupopup.querySelector("input");
      setTimeout(() => {
        textbox.value = contextTab.label;
        textbox.focus();
        textbox.select();
      }, 50);
    });

    return elementsCreated;
  }

  function searchTabs() {
    gTabsPanel.searchTabs();
  }

  function addNTTSidebarHeader() {
    let elementsCreated = [];
    let mainDiv = document.createElement("div");
    mainDiv.setAttribute("id", "NTT-header");
    elementsCreated.push(mainDiv);
    //Insert on top of sidebar
    if (getPref("sidebar.verticalTabs") !== true) {
      setPref("sidebar.verticalTabs", true);
      setTimeout(() => {
        sidebarExpandToggle(true);
      }, 1000);
    }

    let verticalTabs = document.querySelector(["#tabbrowser-tabs"]);
    verticalTabs.prepend(mainDiv);
    let [elements, style] = addTabPanelButton(mainDiv);
    elementsCreated.push(...elements);

    let elements2 = addTabPanelIconSetterAndTabColorPicker();
    elementsCreated.push(...elements2);

    // let searchButton = document.createElement("div");
    // searchButton.setAttribute("id", "search-all-tabs-button");
    // searchButton.setAttribute("class", "button-background");
    // let buttonImage = document.createElement("image");
    // searchButton.appendChild(buttonImage);
    // mainDiv.appendChild(searchButton);
    // searchButton.addEventListener("click", function(aEvent) {
    //   let button = aEvent.button;
    //   if (button != 0) {
    //     return;
    //   }
    //   searchTabs();
    // });

    return [elementsCreated, style];
  }

  function addTabPanelButton(mainDiv) {
    let elementsCreated = [];
    //Add new tab context menu option
    let contextElements = addMoveToPanelMenuInTabContextMenu();
    elementsCreated.push(...contextElements);
    //Create Button on Sidebar top
    let tabPanelGroup = document.createElement("div");
    elementsCreated.push(tabPanelGroup);
    tabPanelGroup.setAttribute("id", "tab-panels-group");

    let tabPanelName = document.createElement("h1");
    tabPanelName.setAttribute("id", "tab-panels-name");
    tabPanelName.setAttribute("class", "tab-panels-text");
    tabPanelName.innerText = nativeTreeTabs.defaultPanelName.value;

    let tabPanelCount = document.createElement("h1");
    tabPanelCount.setAttribute("class", "tab-panels-text");
    tabPanelCount.setAttribute("id", "tab-panels-counter");
    tabPanelCount.innerText = "";

    let dropDownImg = document.createElement("div");
    dropDownImg.setAttribute("class", "dropdown-arrow");

    let tabPanelButton = document.createElement("div");
    tabPanelButton.setAttribute("id", "tab-panels-button");
    tabPanelButton.setAttribute("class", "tab-panel tools-overflow");
    tabPanelButton.setAttribute("type", "icon ghost");
    tabPanelButton.setAttribute("size", "default");
    tabPanelButton.setAttribute("label", "Tab Panels");
    tabPanelButton.setAttribute("tooltiptext", "Open Panels");

    let buttonBackground = document.createElement("div");
    buttonBackground.setAttribute("class", "button-background");
    tabPanelButton.appendChild(buttonBackground);

    let buttonImage = document.createElement("img");

    buttonBackground.appendChild(buttonImage);
    tabPanelGroup.appendChild(tabPanelButton);
    tabPanelGroup.appendChild(tabPanelName);
    tabPanelGroup.appendChild(tabPanelCount);
    tabPanelGroup.appendChild(dropDownImg);
    mainDiv.appendChild(tabPanelGroup);

    //Create Panel list popup
    let menupopup = document.createXULElement("panel");
    elementsCreated.push(menupopup);
    menupopup.setAttribute('id', 'tab-panels-menupopup');
    menupopup.setAttribute('type', 'arrow');
    menupopup.setAttribute('class', 'panel-no-padding');
    menupopup.setAttribute('orient', 'vertical');
    menupopup.setAttribute('position', 'after_start');
    let mainPopupSet = document.getElementById('mainPopupSet');
    mainPopupSet.appendChild(menupopup);

    let panelMenuMainDiv = document.createElement('div');
    panelMenuMainDiv.setAttribute('id', 'tab-panels-menupopup-view');

    //Create new Panel, menuitem
    let subDiv = document.createElement('div');
    subDiv.setAttribute('class', 'add-panel-button');
    let plusIcon = document.createElement('img');
    let menuitem = document.createXULElement('menuitem');
    menuitem.setAttribute('id', 'add-panel-button-menuitem');
    menuitem.setAttribute('label', 'Create a New Panel');

    subDiv.appendChild(plusIcon);
    subDiv.appendChild(menuitem);
    panelMenuMainDiv.appendChild(subDiv);
    menupopup.appendChild(panelMenuMainDiv);

    subDiv.addEventListener("click", (aEvent) => addNewPanelInput(aEvent, menupopup));


    //Create Tab Panel Context Menu
    let panelContext = document.createXULElement("menupopup");
    panelContext.setAttribute('id', 'tab-panels-contextmenu');
    elementsCreated.push(panelContext);
    mainPopupSet.appendChild(panelContext);

    function addContextItem(label, action, activeOnly = false) {
      let item = document.createXULElement('menuitem');
      item.setAttribute('label', label);
      item.setAttribute('data-id', label);
      if (activeOnly) {
        item.setAttribute('activeOnly', '');
      }
      item.addEventListener("click", (aEvent) => {
        action(aEvent)
      });
      panelContext.appendChild(item);
    }

    function addContextMenuSeperator(activeOnly = false) {
      let item = document.createXULElement('menuseparator');
      if (activeOnly) {
        item.setAttribute('activeOnly', '');
      }
      panelContext.appendChild(item);
    }

    let contextMenuitemRename = addContextItem('Rename Panel', (aEvent) => {
      let contextElement = panelContext.contextElement;
      if (contextElement.tagName == "menuitem")
        menuItemPanelRename(panelContext.contextElement, panelContext.panel);
      else {
        panelHeaderRename(aEvent);
      }
    });
    let contextMenuitemSetIcon = addContextItem("Set Icon", (aEvent) => {
      let contextElement = panelContext.contextElement;
      if (contextElement.tagName == "menuitem")
        nativeTreeTabs.setIconAndColorPopup.openIconAndColorSelector(panelContext.panel, "TabPanel", contextElement.parentNode, true);
      else {
        nativeTreeTabs.setIconAndColorPopup.openIconAndColorSelector(panelContext.panel, "TabPanel", contextElement);
      }
    });
    addContextMenuSeperator();

    let contextMenuitemSelectAll = addContextItem('Select Tabs', (aEvent) => {
      window.gBrowser.selectAllTabs();
    }, true);
    let contextMenuReloadAll = addContextItem('Reload Tabs', (aEvent) => {
      window.nativeTreeTabs.tabPanelReloadAll(panelContext.panel);
    });
    let contextMenuitemUnloadAll = addContextItem('Unload Tabs', (aEvent) => {
      window.nativeTreeTabs.tabPanelUnloadAll(panelContext.panel);
    });

    let contextMenuitemBookmark = addContextItem('Bookmark Tabs', (aEvent) => {
      window.nativeTreeTabs.tabPanelBookmark(panelContext.panel);
    }, true);
    addContextMenuSeperator();

    let contextMenuitemUnloadOthers = addContextItem('Unload other Panels', (aEvent) => {
      window.nativeTreeTabs.tabPanelUnloadAllExpect(panelContext.panel);
    });
    let contextMenuitemOpenNewPanel = addContextItem('Open a new Panel', (aEvent) => {
      let forceShow;
      let newPanel = window.nativeTreeTabs.tabPanelOpen(null, null, null, forceShow = true);
      gBrowser.clearMultiSelectedTabs();
      panelHeaderRename();
      nativeTreeTabs.setIconAndColorPopup.initPanelWithIcon(newPanel);
    }, true);
    addContextMenuSeperator(true);

    let contextMenuitemCollapseTrees = addContextItem('Expand trees', (aEvent) => {
      if (aEvent.ctrlKey)
        window.nativeTreeTabs.tabPanelCollapseGroups(panelContext.panel, true);
      window.nativeTreeTabs.tabPanelCollapseTrees(panelContext.panel, true);
    }, true);

    let contextMenuitemExpandTrees = addContextItem('Collapse trees', (aEvent) => {
      if (aEvent.ctrlKey)
        window.nativeTreeTabs.tabPanelCollapseGroups(panelContext.panel);
      window.nativeTreeTabs.tabPanelCollapseTrees(panelContext.panel);
    }, true);

    addContextMenuSeperator();


    let contextMenuitemClose = addContextItem('Close Panel Tabs', (aEvent) => {
      window.nativeTreeTabs.tabPanelClose(panelContext.panel);
    });

    panelContext.addEventListener("popupshowing", function(aEvent) {
      let contextElement = panelContext.contextElement;
      panelContext.childNodes.forEach(function(child) {
        //hide option that target active Panel tabs
        // if the context menu opened
        // from the Panel list popup
        if (contextElement.tagName == "menuitem" && child.hasAttribute("activeOnly"))
          child.style.display = "none";
        else {
          child.style.display = "";
        }
      });
      let contextMenuitemSetIcon = panelContext.querySelector('menuitem[data-id="Set Icon"]');
      if (nativeTreeTabs.selectedPanel.icon != null) {
        contextMenuitemSetIcon.setAttribute('label', "Edit Icon");
      } else {
        contextMenuitemSetIcon.setAttribute('label', "Set Icon");
      }
      let contextMenuitemUnloadOthers = panelContext.querySelector('menuitem[data-id="Unload other Panels"]');
      //hide it if only one Panel is open
      if (window.nativeTreeTabs.tabPanels.length > 1) {
        contextMenuitemUnloadOthers.hidden = false;
      } else {
        contextMenuitemUnloadOthers.hidden = true;
      }
    }, true);

    //Panel dragging in menu to reorder
    let isDragging = false;
    let draggedItem = null;
    let previousNextitem = null;
    let helddown = 0;
    let dragStartPos;

    panelMenuMainDiv.addEventListener("mousedown", (aEvent) => {
      let button = aEvent.button;
      if (button != 0) {
        return;
      }
      aEvent.preventDefault();
      let item = getClosest(aEvent.target, "#tab-panels-menupopup-view > menuitem");
      if (item) {
        helddown = 0;
        isDragging = true;
        draggedItem = item;
        dragStartPos = Array.prototype.indexOf.call(item.parentNode.children, item) - 1;
        let containerOffsetY = draggedItem.offsetTop / 2;
        draggedItem.classList.add("dragging");
        draggedItem.style.top = containerOffsetY + "px";
        draggedItem.style.backgroundColor = "-moz-menuhover";
        document.addEventListener("mousemove", handleMouseMove);
        document.addEventListener("mouseup", handleMouseUp, true);
      }
    });

    let handleMouseMove = function(aEvent) {
      if (isDragging && draggedItem) {
        helddown++;
        let itemSiblings = Array.from(panelMenuMainDiv.querySelectorAll("#tab-panels-menupopup-view > menuitem:not(.dragging)"));
        let nextItem = itemSiblings.find((sibling) => {
          return (
            aEvent.clientY - panelMenuMainDiv.getBoundingClientRect().top <=
            sibling.offsetTop + sibling.offsetHeight / 2
          );
        });
        if (previousNextitem) {
          previousNextitem.style.marginTop = "";
        }
        if (nextItem) {
          nextItem.style.marginTop = "5px";
          previousNextitem = nextItem;
        }
        panelMenuMainDiv.insertBefore(draggedItem, nextItem);
      } else {
        document.removeEventListener("mousemove", handleMouseMove);
      }
    }

    let dragEnds = function(clickOnly = false) {
      if (draggedItem) {
        draggedItem.style.backgroundColor = "";
        draggedItem.classList.remove("dragging");
        isDragging = false;

        //Move all of the Panel tabs in the correct position
        let panelId = draggedItem.getAttribute("panel-id");
        let dragEndPos = Array.prototype.indexOf.call(draggedItem.parentNode.children, draggedItem) - 1;

        if (clickOnly) {
          nativeTreeTabs.tabPanelShow(panelId);
          return;
        }
        if (dragStartPos != dragEndPos) {
          let nextItem;
          let itemSiblings = panelMenuMainDiv.querySelectorAll("#tab-panels-menupopup-view > menuitem:not(.dragging)");
          itemSiblings.forEach((sibling) => {
            sibling.style.marginTop = "";
            if (sibling.previousSibling === draggedItem) {
              nextItem = sibling;
            }
          });
          if (nextItem == null) {
            //last position
            window.nativeTreeTabs.movePanel(panelId, null);
          } else {
            let beforePanelId = nextItem.getAttribute("panel-id");
            window.nativeTreeTabs.movePanel(panelId, beforePanelId);
          }
        }
        draggedItem = null;
      }
    }

    let handleMouseUp = function(aEvent) {
      if (draggedItem) {
        if (helddown > 10) {
          aEvent.preventDefault();
          dragEnds();
        } else {
          let clickOnly;
          dragEnds(clickOnly = true);
        }
      }
      document.removeEventListener("mouseup", handleMouseUp, true);
    }

    tabPanelGroup.addEventListener("auxclick", (aEvent) => {
      let button = aEvent.button;
      if (button == 1) {
        let newPanel = nativeTreeTabs.tabPanelOpen();
        nativeTreeTabs.setIconAndColorPopup.setRandomIcon(newPanel, "TabPanel");
        return;
      }
      aEvent.preventDefault();
      panelContext.contextElement = tabPanelGroup;
      panelContext.panel = window.nativeTreeTabs.selectedPanel;
      panelContext.openPopupAtScreen(aEvent.screenX, aEvent.screenY, false, aEvent);
    });

    tabPanelGroup.addEventListener("click", function(aEvent) {
      if (aEvent.target !== tabPanelButton && !tabPanelButton.contains(aEvent.target)) {
        let foundInput = tabPanelGroup.querySelectorAll(":scope > input");
        if (foundInput.length > 0) {
          return;
        }
      }
      window.nativeTreeTabs.tabPanels.forEach((item) => {
        updateCountInMenu(item, menupopup, true)
      }, this);
      let items = menupopup.querySelectorAll("[panel-id]");
      if (items.length === 1) {
        items[0].style.display = "none"
      } else {
        items.forEach((item) => {
          item.style.display = "";
        });
      }
      menupopup.openPopup(tabPanelButton, "after_start", 6, 0, false, false);
    });

    makePopupStayOpen(menupopup, dragEnds);

    let style = loadTabPanelsstyle();
    return [elementsCreated, style];
  }

  function addMoveToPanelMenuInTabContextMenu() {
    let tabContextMenu = document.getElementById("tabContextMenu");
    if (!tabContextMenu) return;

    let elementsCreated = [];

    let submenu = document.createXULElement("menu");
    elementsCreated.push(submenu);
    submenu.setAttribute("id", "moveTopanel-tab-submenu");
    submenu.setAttribute("custom-context-item", "");
    try {
      if (TabContextMenu.MENU_SECTIONS) {
        if (!TabContextMenu.MENU_SECTIONS.classic.tabContextMenu[0].items.includes(("#" + submenu.id)))
          TabContextMenu.MENU_SECTIONS.classic.tabContextMenu[0].items.splice(2, 0, ("#" + submenu.id));
        if (!TabContextMenu.MENU_SECTIONS.altstructure.tabContextMenu[2].items.includes(("#" + submenu.id)))
          TabContextMenu.MENU_SECTIONS.altstructure.tabContextMenu[2].items.splice(1, 0, ("#" + submenu.id));
      }
    } catch (error) {
      console.error(error);
    }
    submenu.setAttribute("label", "Move to Panel...");
    submenu.setAttribute("accesskey", "a");

    let menupopup = document.createXULElement("menupopup");
    elementsCreated.push(menupopup);
    menupopup.setAttribute("id", "tab-context-panel-actions");
    addMenuItem(menupopup, "Create New Panel", (aTab, aEvent) => {
      let forceShow = true;
      let tabs = (multiSelected(TabContextMenu.contextTab)) ?
        gBrowser.selectedTabs : [TabContextMenu.contextTab];
      let newPanel = window.nativeTreeTabs.tabPanelOpen(tabs, null, null, forceShow);
      gBrowser.clearMultiSelectedTabs();
      panelHeaderRename();
      nativeTreeTabs.setIconAndColorPopup.initPanelWithIcon(newPanel);
    }, false, "tab-context-create-new-panel");
    //Insert before tab Group entry
    submenu.appendChild(menupopup);

    let context_moveTabToGroup = document.getElementById("context_moveTabToGroup");
    if (context_moveTabToGroup) {
      tabContextMenu.insertBefore(submenu, context_moveTabToGroup.nextSibling);
    }

    let tabGroupMoveToWindow = document.getElementById("tabGroupEditor_moveGroupToNewWindow");
    if (tabGroupMoveToWindow) {
      let tabGroupMoveToPanel = document.createXULElement("menu");
      elementsCreated.push(tabGroupMoveToPanel);
      tabGroupMoveToPanel.setAttribute("id", "moveTopanel-tabgroup-submenu");
      tabGroupMoveToPanel.setAttribute("class", "subviewbutton");
      tabGroupMoveToPanel.setAttribute("label", "Move to Panel...");
      tabGroupMoveToPanel.setAttribute("accesskey", "a");

      let groupSubPopup = document.createXULElement("menupopup");
      elementsCreated.push(groupSubPopup);
      groupSubPopup.setAttribute("id", "tabgroup-context-panel-actions");
      addMenuItem(groupSubPopup, "Create New Panel", (aTab, aEvent) => {
        let forceShow = (aEvent.ctrlKey) ? true : false;
        let group = gBrowser.tabGroupMenu.activeGroup.tabs.slice();
        group.forEach(function(tab) {
          skipNextMoveCheck(tab);
        });
        let panelIndex, groupOpen;
        let newPanel = window.nativeTreeTabs.tabPanelOpen(group, null, null, forceShow, panelIndex = null, groupOpen = true);
        group.forEach(function(tab) {
          removeSkipNextMoveCheck(tab);
        });
        setTimeout(() => {
          gBrowser.tabGroupMenu.close();
        }, 30);
        panelHeaderRename();
        nativeTreeTabs.setIconAndColorPopup.initPanelWithIcon(newPanel);
      }, false, "tab-context-create-new-panel");

      groupSubPopup.addEventListener("popupshowing", function(aEvent) {
        while (groupSubPopup.childNodes.length > 1) {
          groupSubPopup.removeChild(groupSubPopup.lastChild);
        }
        window.nativeTreeTabs.tabPanels.forEach(function(panel) {
          let item = addMenuItem(groupSubPopup, "" + panel.label, (aTab, aEvent) => {
            let forceShow = (aEvent.ctrlKey) ? true : false;
            let group = gBrowser.tabGroupMenu.activeGroup.tabs.slice();
            group.forEach(function(tab) {
              skipNextMoveCheck(tab);
            });
            window.nativeTreeTabs.moveTabsToPanel(group, panel, forceShow, true);
            group.forEach(function(tab) {
              removeSkipNextMoveCheck(tab);
            });
            setTimeout(() => {
              gBrowser.tabGroupMenu.close();
            }, 30);
          }, false, "moveTo-panel-" + panel.id.toString());
          if (panel === window.nativeTreeTabs.selectedPanel) {
            item.disabled = true;
          }
        });
      }, true);
      tabGroupMoveToPanel.appendChild(groupSubPopup);
      tabGroupMoveToWindow.parentNode.insertBefore(tabGroupMoveToPanel, tabGroupMoveToWindow);
    }
    return elementsCreated;
  }

  function addTabPanelIconSetterAndTabColorPicker() {
    //create the popup to select icon for a Tab Panel
    // or custom colors for a tab
    let elementsCreated = [];
    const ICONS = [
         "barbell", "bike", "book", "briefcase", "canvas", "craft", "default-favicon", "diamond", "flower", "folder", "hammer", "heart", "heart-rate", "history", "leaf", "lightbulb", "makeup", "message", "musical-note", "palette", "paw-print", "plane", "present", "shopping", "soccer", "sparkle-single", "star", "video-game-controller"
    ];
    const ICONS_LENGTH = ICONS.length;

    // ---------- Build the popup ----------
    let iconSetPopup = document.createXULElement("panel");
    iconSetPopup.id = "icon-selector-popup";
    iconSetPopup.setAttribute("type", "arrow");
    iconSetPopup.setAttribute("orient", "vertical");
    iconSetPopup.mode = "";
    elementsCreated.push(iconSetPopup);

    let title = document.createXULElement("label");
    title.setAttribute("class", "iconSetPopup-title");
    iconSetPopup.appendChild(title);

    let targetToggle = document.createElement("div");
    targetToggle.setAttribute("class", "color-target-toggle");

    function highlightTargetButtons() {
      const isBg = iconSetPopup.colorTarget === "background";
      btnBg.toggleAttribute("checked", isBg);
      btnText.toggleAttribute("checked", !isBg);
    }

    function updateColorPopupTitle() {
      if (iconSetPopup.mode !== "NestTabColor") {
        title.setAttribute("value", "Select Icon");
        return;
      }
      title.setAttribute(
        "value",
        iconSetPopup.colorTarget === "text" ?
        "Custom Text Color" :
        "Custom Background Color"
      );
    }

    function getTabsForColorEdit() {
      return TabContextMenu.contextTabs != null ?
        TabContextMenu.contextTabs :
        (gBrowser.selectedTabs.length > 1) ? (gBrowser.selectedTabs) : (iconSetPopup.element) ? [iconSetPopup.element] : [];
    }

    function switchColorTarget(newTarget) {
      // Revert temporary edits on the previous target
      // load stored color for the new target
      if (iconSetPopup.mode !== "NestTabColor") return;
      if (iconSetPopup.colorTarget === newTarget) return;

      const tabs = getTabsForColorEdit();
      const previousTarget = iconSetPopup.colorTarget;

      // Undo temporary changes for the target we are leaving
      tabs.forEach((tab) => {
        if (previousTarget === "background") {
          // Drop temporary bg preview, restore saved bg or clear
          const saved = getCustomTabValue(tab, "customColor");
          if (saved) {
            tab.style.setProperty("--custom-background-color", saved);
          } else {
            tab.style.removeProperty("--custom-background-color");
          }
        } else {
          // Leaving text, restore saved text or clear
          const saved = getCustomTabValue(tab, "customTextColor");
          if (saved) {
            tab.style.setProperty("--custom-text-color", saved);
          } else {
            tab.style.removeProperty("--custom-text-color");
          }
        }
        // Keep customColor attr only if something permanent exists
        if (
          !getCustomTabValue(tab, "customColor") &&
          !getCustomTabValue(tab, "customTextColor")
        ) {
          tab.removeAttribute("customColor");
          tab.removeAttribute("customColorPreview");
        } else {
          tab.removeAttribute("customColorPreview");
          tab.setAttribute("customColor", "");
        }
      });
      rebuildPresets(newTarget);
      temporary = false;
      iconSetPopup.colorTarget = newTarget;
      highlightTargetButtons();
      updateColorPopupTitle();
      updateRemoveButtonVisibility();

      // Load the new target's stored color into the picker (or a sensible default)
      const el = iconSetPopup.element;
      let stored =
        newTarget === "text" ?
        getCustomTabValue(el, "customTextColor") :
        getCustomTabValue(el, "customColor");

      if (!stored) {
        // Defaults when nothing saved yet
        stored =
          newTarget === "text" ?
          isDarkTheme() ?
          "#f2f2f7ff" :
          "#1a1a1aff" :
          isDarkTheme() ?
          "#0a84ffb3" :
          "#0a84ffeb";
      }
      setColor(stored, true, true);
    }

    let btnBg = document.createXULElement("button");
    btnBg.setAttribute("label", "Background");
    btnBg.setAttribute("data-target", "background");

    let btnText = document.createXULElement("button");
    btnText.setAttribute("label", "Text");
    btnText.setAttribute("data-target", "text");

    btnBg.addEventListener("command", () => switchColorTarget("background"));
    btnText.addEventListener("command", () => switchColorTarget("text"));

    targetToggle.appendChild(btnBg);
    targetToggle.appendChild(btnText);
    iconSetPopup.appendChild(targetToggle);
    iconSetPopup.colorTarget = "background";
    highlightTargetButtons();

    let grid = document.createElement("div");
    grid.setAttribute("class", "icon-grid");
    iconSetPopup.appendChild(grid);

    // Populate dynamically
    ICONS.forEach(iconName => {
      let button = document.createXULElement("toolbarbutton");
      button.classList.add("icon-selector");
      button.classList.add("profile-icon-option");
      button.setAttribute("iconName", iconName);
      button.setAttribute("tooltiptext", iconName);
      button.style.setProperty("list-style-image", `url("chrome://browser/content/profiles/assets/48_${iconName}.svg")`);
      button.addEventListener("command", () => {
        iconSetPopup.selected = button;
        changeSelected(iconName);
        handleApply();
      });
      grid.appendChild(button);
    });

    function changeSelected(iconName) {
      iconSetPopup.querySelectorAll(".profile-icon-option").forEach(button => {
        const isSelected = button.getAttribute("iconName") === iconName;
        button.toggleAttribute("checked", isSelected);
        button.style.outline = isSelected ? "2px solid var(--focus-outline-color, #0a84ff)" : "";
        button.style.outlineOffset = isSelected ? "2px" : "";
        button.style.backgroundColor = isSelected ?
          "var(--arrowpanel-dimmed, rgba(0,0,0,.08))" :
          "";
      });
    }
    // ---------- Color picker section ----------

    let currentHue = 210;
    let currentSat = 90;
    let currentLight = 55;
    let currentOpacity = 80;
    let currentColor = hslToHex(currentHue, currentSat, currentLight, currentOpacity / 100);

    let colorSection = document.createElement("div");
    colorSection.setAttribute("class", "color-section");

    // Preset colors
    /* ***** preserve:start */
    const PRESET_BASES_BACKGROUND = [
      { h: 221, s: 90, l: 55 }, // blue
      { h: 140, s: 70,  l: 42 }, // green
      { h: 35,  s: 100, l: 52 }, // orange
      { h: 4,   s: 90,  l: 55 }, // red
      { h: 280, s: 75,  l: 55 }, // purple
      { h: 197, s: 100, l: 60}, // cyan
      { h: 328, s: 100, l: 58 }, // pink/red
      { h: 308, s: 90,  l: 58 }, // pink/blue
      { h: 55,  s: 100, l: 60 }, // yellow
      { h: 30,  s: 35,  l: 45 }, // brown/tan
      { h: 0,   s: 0,   l: 70 }, // gray
      { h: 45,  s: 85,  l: 58 }, // gold
      { h: 0,   s: 0,   l: 50 }, // mid gray
      { h: 0,   s: 0,   l: 62 }, // light gray
      { h: 0,   s: 0,   l: 78 }, // very light / silver
      { h: 0,   s: 0,   l: 100 }, // white
      { h: 240, s: 6,   l: 18 }, // near-black
    ];
    const PRESET_BASES_TEXT = [
      { h: 0, s: 0, l: 100 },   // white
      { h: 0, s: 0, l: 92 },
      { h: 0, s: 0, l: 75 },
      { h: 0, s: 0, l: 55 },
      { h: 0, s: 0, l: 30 },
      { h: 0, s: 0, l: 10 },    // near black
      { h: 221, s: 90, l: 77 }, // blue
      { h: 140, s: 100, l: 77 }, // green
      { h: 4, s: 100, l: 70 },   // red
      { h: 35, s: 100, l: 77 }, // orange
      { h: 280, s: 75, l: 77 }, // purple
      { h: 197, s: 100, l: 66 },// cyan
      { h: 328, s: 90, l: 77 }, // pink
      { h: 55, s: 100, l: 88 }, // gold 
      { h: 30, s: 40, l: 40 },  // brown
      { h: 210, s: 15, l: 70 }, // cool gray
      { h: 210, s: 15, l: 35 },
    ];
    /* ***** preserve:end */

    let presetsRow = document.createElement("div");
    presetsRow.setAttribute("class", "presets-row");

    function getPresetsForTheme(target = null) {
      // Light/Dark theme aware
      const darkTheme = isDarkTheme();
      const bases =
        target === "text" ? PRESET_BASES_TEXT : PRESET_BASES_BACKGROUND;
      return bases.map(p => {
        let l = p.l;
        if (target === "text") {
          if (darkTheme) {
            if (p.s === 0) {
              l = Math.min(100, Math.max(l, 70));
            } else {
              l = Math.min(100, Math.max(48, l));
            }
          } else {
            if (p.s === 0) {
              l = Math.max(0, Math.min(l, 35));
            } else {
              l = Math.max(0, Math.min(42, l));
            }
          }
        } else {
          l = (target != null) ?
            darkTheme ? Math.max(0, p.l - 20) : Math.min(100, p.l + 17) :
            darkTheme ? Math.min(100, p.l + 10) : Math.max(0, p.l - 18);
        }
        return hslToHex(p.h, p.s, l, 1).slice(0, 7);
      });
    }

    function rebuildPresets(target = null) {
      const darkTheme = isDarkTheme();
      let defaultOpacity = (darkTheme) ? "b3" : "eb"; // b3 ≈ 70%
      while (presetsRow.firstChild) presetsRow.firstChild.remove();
      getPresetsForTheme(target).forEach(color => {
        let swatch = document.createElement("div");
        swatch.setAttribute("class", "color-swatch");
        swatch.style.setProperty("background", color);
        swatch.addEventListener("click", () => {
          if (iconSetPopup.mode === "NestTabColor") {
            // Text presets: full opacity (readable)
            if (iconSetPopup.colorTarget === "text") {
              setColor(color + "ff", true);
            } else {
              // Preset click for tab color, keep hue/sat/light, force 70% opacity
              setColor(color + defaultOpacity, true);
            }
          } else {
            setColor(color, true); // icons: full opacity
          }
        });
        swatch.dataset.color = color.toLowerCase();
        presetsRow.appendChild(swatch);
      });
    }
    rebuildPresets();
    colorSection.appendChild(presetsRow);

    function highlightPreset(color) {
      const solid = resolveToHex(color).slice(0, 7);
      presetsRow.querySelectorAll("div").forEach(s => {
        s.style.borderColor =
          s.dataset.color.toLowerCase() === solid.toLowerCase() ?
          "var(--focus-outline-color, #0a84ff)" :
          "transparent";
      });
    }

    // Hue slider
    let hueLabel = document.createXULElement("label");
    hueLabel.setAttribute("value", "Hue");
    hueLabel.setAttribute("class", "hsl-label");
    colorSection.appendChild(hueLabel);

    let hueSlider = document.createElement("input");
    hueSlider.setAttribute("class", "hsl-slider");
    hueSlider.type = "range";
    hueSlider.min = 0;
    hueSlider.max = 360;
    hueSlider.value = currentHue;
    hueSlider.style.setProperty(
      "background",
      `linear-gradient(to right, #ff0000, #ffff00, #00ff00, #00ffff, #0000ff, #ff00ff, #ff0000)`
    );
    colorSection.appendChild(hueSlider);

    // Saturation slider
    let satLabel = document.createXULElement("label");
    satLabel.setAttribute("value", "Saturation");
    satLabel.setAttribute("class", "hsl-label");
    colorSection.appendChild(satLabel);

    let satSlider = document.createElement("input");
    satSlider.setAttribute("class", "hsl-slider");
    satSlider.type = "range";
    satSlider.min = 0;
    satSlider.max = 100;
    satSlider.value = currentSat;
    satSlider.style.setProperty(
      "background",
      `linear-gradient(to right, #888, ${hslToHex(currentHue, 100, currentLight, 1).slice(0, 7)})`
    );
    colorSection.appendChild(satSlider);

    // Lightness slider
    let lightLabel = document.createXULElement("label");
    lightLabel.setAttribute("value", "Lightness");
    lightLabel.setAttribute("class", "hsl-label");
    colorSection.appendChild(lightLabel);

    let lightSlider = document.createElement("input");
    lightSlider.setAttribute("class", "hsl-slider");
    lightSlider.type = "range";
    lightSlider.min = 0;
    lightSlider.max = 100;
    lightSlider.value = currentLight;
    lightSlider.style.setProperty(
      "background",
      `linear-gradient(to right, #000, #888, #fff)`
    );
    colorSection.appendChild(lightSlider);

    // Opacity slider (tab color only)
    let opacityLabel = document.createXULElement("label");
    opacityLabel.setAttribute("value", "Opacity");
    opacityLabel.setAttribute("class", "hsl-label");
    opacityLabel.setAttribute("id", "opacity-label");
    colorSection.appendChild(opacityLabel);

    let opacitySlider = document.createElement("input");
    opacitySlider.setAttribute("class", "hsl-slider");
    opacitySlider.setAttribute("id", "opacity-slider");
    opacitySlider.type = "range";
    opacitySlider.min = 0;
    opacitySlider.max = 100;
    opacitySlider.value = currentOpacity;
    opacitySlider.style.setProperty(
      "background",
      `linear-gradient(to right, transparent, ${hslToHex(currentHue, currentSat, currentLight, 1).slice(0, 7)})`
    );
    colorSection.appendChild(opacitySlider);

    // Current color preview
    let previewRow = document.createElement("div");
    previewRow.setAttribute("class", "preview-row");

    let previewSwatch = document.createElement("div");
    previewSwatch.setAttribute("class", "preview-swatch");
    previewSwatch.style.setProperty("background", `${currentColor}`);

    let hexLabel = document.createXULElement("label");
    hexLabel.setAttribute("value", currentColor);
    hexLabel.style.cssText = "margin: 0; font-family: monospace; font-size: 1.05em;";

    let temporary = false;

    previewRow.appendChild(previewSwatch);
    previewRow.appendChild(hexLabel);
    colorSection.appendChild(previewRow);
    iconSetPopup.appendChild(colorSection);

    // ---------- live update ----------
    function getDisplayColor() {
      // "NestTabColor" => #RRGGBBAA with slider opacity
      // Icons / panels => #RRGGBBFF (100%)
      const a =
        iconSetPopup.mode === "NestTabColor" ? currentOpacity / 100 : 1;
      return hslToHex(currentHue, currentSat, currentLight, a);
    }

    function updateIconsColor() {
      currentColor = getDisplayColor();
      previewSwatch.style.background = currentColor;
      temporaryPreview();
      hexLabel.setAttribute("value", currentColor);
      // Icons always use opaque #RRGGBB
      const solid = currentColor.slice(0, 7);
      iconSetPopup.querySelectorAll(".profile-icon-option").forEach(button => {
        button.style.stroke = solid;
      });
      // Keep saturation slider gradient in sync with current hue/lightness
      satSlider.style.background = `linear-gradient(to right, #888, ${hslToHex(
          currentHue,
          100,
          currentLight,
          1
        ).slice(0, 7)})`;
      opacitySlider.style.background = `linear-gradient(to right, transparent, ${solid})`;
    }

    function setColor(color, syncSliders = false, init = false) {
      // Resolve var(--...), "red", "rgb(...)", etc. to hex
      const {
        hex,
        h,
        s,
        l
      } = parseColor(color, iconSetPopup);

      if (syncSliders) {
        currentHue = h;
        currentSat = s;
        currentLight = l;
        hueSlider.value = currentHue;
        satSlider.value = currentSat;
        lightSlider.value = currentLight;

        if (iconSetPopup.mode === "NestTabColor") {
          currentOpacity = Math.round(alphaFromHex(hex) * 100);
          // New colors with no alpha in source still get 80% if fully opaque
          // and caller just picked a preset, presets are opaque; leave slider
          // as-is unless stored color had alpha < 1 or we explicitly set default.
          opacitySlider.value = currentOpacity;
        } else {
          currentOpacity = 100;
          opacitySlider.value = 100;
        }

      }
      if (!init) {
        handleApply();
      }
      updateIconsColor();
      highlightPreset(hex);
    }

    function updateFromSliders() {
      currentHue = Number(hueSlider.value);
      currentSat = Number(satSlider.value);
      currentLight = Number(lightSlider.value);
      currentOpacity = Number(opacitySlider.value);
      updateIconsColor();
      handleApply();
      highlightPreset(""); // clear preset highlight
    }

    hueSlider.addEventListener("input", updateFromSliders);
    satSlider.addEventListener("input", updateFromSliders);
    lightSlider.addEventListener("input", updateFromSliders);
    opacitySlider.addEventListener("input", updateFromSliders);

    let buttonBox = document.createXULElement("vbox");
    buttonBox.setAttribute("class", "icon-selector-buttons");

    let doneButton = document.createXULElement("button");
    doneButton.setAttribute("class", "icon-selector-action-btn");
    doneButton.setAttribute("label", "Done");

    let removeButton = document.createXULElement("button");
    removeButton.setAttribute("class", "icon-selector-action-btn");
    removeButton.setAttribute("label", "Remove icon");

    function hasSavedColorForTarget(tab, target) {
      if (!tab) return false;
      if (target === "text") {
        return !!getCustomTabValue(tab, "customTextColor");
      }
      return !!getCustomTabValue(tab, "customColor");
    }

    function anyTabHasSavedColor(tabs, target) {
      return tabs.some((t) => hasSavedColorForTarget(t, target));
    }

    function updateRemoveButtonVisibility() {
      if (iconSetPopup.mode !== "NestTabColor") {
        // icon modes keep their own logic
        return;
      }
      const tabs = getTabsForColorEdit();
      const target = iconSetPopup.colorTarget || "background";
      const hasColor = anyTabHasSavedColor(tabs, target);

      if (hasColor) {
        removeButton.removeAttribute("hidden");
        removeButton.setAttribute(
          "label",
          target === "text" ? "Default" : "Restore"
        );
      } else {
        removeButton.setAttribute("hidden", "true");
      }
    }

    function temporaryPreview() {
      if (iconSetPopup.mode != "NestTabColor") return;
      getTabsForColorEdit().forEach((tab) => {
        nativeTreeTabs.setTabCustomColorTemporary(
          tab,
          currentColor.toString(),
          iconSetPopup.colorTarget || "background"
        );
        temporary = true;
      });
    }

    function applyCurrentSelection({
      close = false
    } = {}) {
      if (iconSetPopup.mode == "NestTabColor") {
        const target = iconSetPopup.colorTarget || "background";
        getTabsForColorEdit().forEach((tab) => {
          nativeTreeTabs.setTabCustomColor(
            tab,
            getDisplayColor().toString(),
            target,
            close
          );
        });
        updateRemoveButtonVisibility();
        if (close) {
          iconSetPopup.hidePopup();
          temporary = false;
        }
        return;
      }
      // Existing icon / panel path
      if (iconSetPopup.selected != null) {
        let iconName = iconSetPopup.selected.getAttribute("iconName");
        let solid = getDisplayColor().slice(0, 7);
        let string = iconName.toString() + "," + solid.toString();
        if (iconSetPopup.mode == "TabPanel") {
          nativeTreeTabs.setPanelIcon(iconSetPopup.element, string);
          updateCountInMenu(iconSetPopup.element, null, true);
        } else if (iconSetPopup.mode == "NestTab") {
          nativeTreeTabs.setTabCustomIcon(iconSetPopup.element, string);
        }
      }
      temporary = false;
      if (close) iconSetPopup.hidePopup();
    }

    function handleApply() {
      applyCurrentSelection({
        close: false
      });
    }

    function handleDone() {
      applyCurrentSelection({
        close: true
      });
    }

    function handleRemove() {
      if (iconSetPopup.mode == "TabPanel") {
        nativeTreeTabs.removePanelIcon(iconSetPopup.element);
        let updateIcon;
        updateCountInMenu(iconSetPopup.element, null, updateIcon = true);
      } else if (iconSetPopup.mode == "NestTab") {
        nativeTreeTabs.removeTabCustomIcon(iconSetPopup.element);
      } else if (iconSetPopup.mode == "NestTabColor") {
        const target = iconSetPopup.colorTarget || "background";
        getTabsForColorEdit().forEach((tab) => {
          nativeTreeTabs.removeTabCustomColor(tab, target);
        });
        temporary = false;
        // hides Remove when nothing left for this target
        updateRemoveButtonVisibility();
        // stay open so user can still edit the other target if they want
        return;
      }
      iconSetPopup.hidePopup();
    }

    doneButton.addEventListener("command", () => {
      iconSetPopup.hidePopup();
    });

    removeButton.addEventListener("command", handleRemove);
    buttonBox.appendChild(doneButton);
    buttonBox.appendChild(removeButton);
    iconSetPopup.appendChild(buttonBox);
    document.getElementById("mainPopupSet").appendChild(iconSetPopup);

    function randomColorHSL(base, colorful, salt, bright, parse = false) {
      //bright max value == (255 - base)/3
      let mid = randomInRange(base, base + bright)
      mid = Math.max(0, Math.min(100, mid));
      let saturation = randomInRange(colorful - salt, colorful + salt);
      saturation = Math.max(0, Math.min(100, saturation));
      let hue = randomInRange(0, 360)
      const color = "hsl(" + hue + "," + saturation + "," + mid + ")";
      if (parse) {
        let hex = hslToHex(hue, saturation, mid);
        return {
          hex,
          hue,
          saturation,
          mid
        };
      }
      return hslToHex(hue, saturation, mid);
    }

    function getNotUsedIcon(type) {
      const randN = randomInRange(0, ICONS_LENGTH - 1);
      let alreadyIncluded = [];

      if (type == "TabPanel") {
        let panelsWithIcons = nativeTreeTabs.tabPanels.filter(p => p.icon != null);
        panelsWithIcons.forEach((p) => {
          if (!alreadyIncluded.includes(p.icon))
            alreadyIncluded.push(p.icon)
        });
      } else if (type == "NestTab") {
        let nestTabsWithIcons = gBrowser.tabs.filter(t => t.hasAttribute("nestTab") && t.hasAttribute("customIcon"));
        nestTabsWithIcons.forEach((p) => {
          let nestIconData = getCustomTabValue(p, "customIcon");
          if (nestIconData) {
            nestIconData = nestIconData.split(",");
            let nestIcon;
            if (nestIconData.length == 2) {
              nestIcon = nestIconData[0];
            }
            if (nestIcon && !alreadyIncluded.includes(nestIcon))
              alreadyIncluded.push(nestIcon);
          }
        });
      }
      let i = randN;
      while (true) {
        if (alreadyIncluded.includes(ICONS[i]))
          i++;
        else
          break;
        if (i == randN)
          break;
        if (i == ICONS_LENGTH)
          i = 0;
      }
      return ICONS[i];
    }

    // Script wide accessible functions
    nativeTreeTabs.setIconAndColorPopup.setRandomIcon = function(element, type) {
      const {
        hex,
        h,
        s,
        l
      } = (isDarkTheme()) ?
      randomColorHSL(65, 60, 35, 15, true):
        randomColorHSL(40, 80, 10, 15, true);

      const randomIcon = getNotUsedIcon(type);
      let string = randomIcon + "," + hex;
      if (type == "TabPanel") {
        nativeTreeTabs.setPanelIcon(element, string);
        let updateIcon;
        updateCountInMenu(element, null, updateIcon = true);
      } else if (type == "NestTab") {
        nativeTreeTabs.setTabCustomIcon(iconSetPopup.element, string);
      }
    }

    nativeTreeTabs.setIconAndColorPopup.openIconAndColorSelector = function(element, type, anchor, side = false) {
      let iconSetPopup = document.getElementById("icon-selector-popup");
      if (iconSetPopup == null) return;
      iconSetPopup.mode = type;
      let currentSelected;
      let color;
      let foundStored = false;
      rebuildPresets(type);
      let darkTheme = isDarkTheme();
      iconSetPopup.selected = null;
      iconSetPopup.element = element;

      if (type == "TabPanel") {
        if (element.icon == null) {
          //pick a random icon (if possible, not already used) if Panel hasn't one set
          currentSelected = getNotUsedIcon("TabPanel");
          removeButton.setAttribute("hidden", "true");
        } else {
          removeButton.removeAttribute("hidden");
          removeButton.setAttribute("label", "Remove icon");
          currentSelected = element.icon;
        }
        if (element.iconColor)
          color = element.iconColor;
        else {
          color = randomColorHSL(60, 60, 40, 9);
        }
      }

      if (type == "NestTab") {
        if (element.hasAttribute("customIcon")) {
          //pick a random icon (if possible, not already used) if Panel hasn't one set
          let icon = getCustomTabValue(element, "customIcon");
          if (icon) {
            icon = icon.split(",");
            if (icon.length == 2) {
              currentSelected = icon[0];
              color = icon[1];
              foundStored = true;
              removeButton.removeAttribute("hidden");
              removeButton.setAttribute("label", "Default icon");
            }
          }
        }
        if (foundStored == false) {
          if (darkTheme)
            color = randomColorHSL(65, 50, 35, 20);
          else
            color = randomColorHSL(40, 80, 10, 15);

          currentSelected = getNotUsedIcon("NestTab");
          removeButton.setAttribute("hidden", "true");
        }
      }
      if (type == "NestTabColor") {
        if (element.hasAttribute("customColor")) {
          //pick a random icon (if possible, not already used) if the Panel hasn't one set
          color = getCustomTabValue(element, "customColor");
          if (color) {
            foundStored = true;
            removeButton.removeAttribute("hidden");
            removeButton.setAttribute("label", "Default");
          }
        }
        if (foundStored == false) {
          if (darkTheme)
            color = randomColorHSL(30, 65, 35, 0);
          else
            color = randomColorHSL(70, 80, 15, 15);
          color = resolveToHex(color).slice(0, 7) + "b3"; // b3 ≈ 70%
          removeButton.setAttribute("hidden", "true");
        }
        title.setAttribute("value", "Select Color");
        targetToggle.removeAttribute("hidden");
        iconSetPopup.colorTarget = "background";
        rebuildPresets("background");
        highlightTargetButtons();
        updateColorPopupTitle();
        grid.setAttribute("hidden", "true");
        previewRow.removeAttribute("hidden");
        opacityLabel.removeAttribute("hidden");
        opacitySlider.removeAttribute("hidden");
        // Show/hide Remove for current target (background on open)
        updateRemoveButtonVisibility();
      } else {
        title.setAttribute("value", "Select Icon");
        targetToggle.style.display = "none";
        grid.removeAttribute("hidden");
        previewRow.setAttribute("hidden", "true");
        currentOpacity = 100;
        opacitySlider.value = 100;
        opacityLabel.setAttribute("hidden", "true");
        opacitySlider.setAttribute("hidden", "true");

        iconSetPopup.querySelectorAll(".profile-icon-option").forEach(button => {
          const isSelected = button.getAttribute("iconName") === currentSelected;
          button.toggleAttribute("checked", isSelected);
          if (isSelected)
            iconSetPopup.selected = button;
          button.style.outline = isSelected ? "2px solid var(--focus-outline-color, #0a84ff)" : "";
          button.style.outlineOffset = isSelected ? "2px" : "";
          button.style.backgroundColor = isSelected ?
            "var(--arrowpanel-dimmed, rgba(0,0,0,.08))" :
            "";
        });
      }
      // Initialize color + sliders from argument
      setColor(color || "#0a84ffb3", true);
      if (side || type != "TabPanel")
        iconSetPopup.openPopup(anchor, "topright topleft", 0, 0, false, false);
      else
        iconSetPopup.openPopup(anchor, "after_start", 0, 0, false, false);

      window.addEventListener("keypress", doneOnEnter);
      iconSetPopup.addEventListener("popuphiding", (aEvent) => {
        if (iconSetPopup.mode == "NestTabColor") {
          getTabsForColorEdit().forEach((tab) => {
            tab.removeAttribute("customColorPreview");
            if (temporary) {
              nativeTreeTabs.removeTabCustomColorPreview(tab);
            }
          });
        }
        window.removeEventListener("keypress", doneOnEnter);
      });
    };

    function doneOnEnter(aEvent) {
      if (aEvent.key === "Enter") handleDone();
    }

    nativeTreeTabs.setIconAndColorPopup.initPanelWithIcon = function(newPanel) {
      nativeTreeTabs.setIconAndColorPopup.setRandomIcon(newPanel, "TabPanel");
      nativeTreeTabs.setIconAndColorPopup.openIconAndColorSelector(newPanel, "TabPanel", document.getElementById("NTT-header"), true);
    };

    return elementsCreated;
  }

  function updatePinnedTabsHeight() {
    SidebarController._state.expandedPinnedTabsHeight = null;
    SidebarController._state.updatePinnedTabsHeight();
  }

  function smartSidebarResize(enable) {
    if (enable) {
      //sidebar autohide
      window.addEventListener('sizemodechange', toggleSidebars, {
        capture: true
      });
      toggleSidebars();
    } else {
      sidebarExpandToggle(true);
      setPref("sidebar.visibility", "always-show");
      window.removeEventListener('sizemodechange', toggleSidebars, {
        capture: true
      });
    }
  }

  function colorizeTabsByDomain(enable) {
    if (enable && window.nativeTreeTabs._initialized) {
      if (nativeTreeTabs.generatedColors == null || nativeTreeTabs.generatedColors.length == 0) {
        // color gen hasn't run
        nativeTreeTabs.generateColorsForAutoColorize();
      }
      gBrowser.tabs.forEach((tab) => {
        if (tab._nttInitialized) {
          window.nativeTreeTabs.autoColorizeTabByDomain(tab);
        }
      });
    }
  }

  function sidebarExpandToggle(toggle) {
    if (typeof SidebarController._state.updateVisibility == "function") {
      SidebarController._state.updateVisibility(false, toggle);
    } else {
      SidebarController._state.launcherExpanded = toggle;
    }
  }

  function toggleSidebars() {
    if (nativeTreeTabs.autohideSidebar.value) {
      if (window.windowState === 1) {
        sidebarExpandToggle(true);
        if (nativeTreeTabs.autohideSidebarNormalModeAutoExpand.value)
          setPref("sidebar.visibility", "always-show");
      } else if (window.windowState === 3) {
        if (nativeTreeTabs.autohideSidebarNormalModeAutoExpand.value)
          setPref("sidebar.visibility", "expand-on-hover");
        else
          setPref("sidebar.visibility", "always-show");
        sidebarExpandToggle(false);
      }
    }
  }

  function clearAlwaysOnTab(aTab) {
    //remove the tab browser panel attributes
    removeTabBrowserAlwaysOn(aTab)
    aTab.removeAttribute("alwaysOn");
    //remove indicator
    let localAlwaysOnIndicator = aTab.querySelector(".tab-always-on");
    if (localAlwaysOnIndicator != null) {
      localAlwaysOnIndicator.remove();
    }
  }

  function clearAlwaysOn(tabs = null) {
    //Remove the attributes that make a tab always displaying
    // if no tab was given search all tabs
    if (tabs == null)
      tabs = gBrowser.tabs.filter(t => t.hasAttribute("alwaysOn") && !t.hasAttribute("tabPanel-hidden"));
    tabs.forEach((t) => {
      clearAlwaysOnTab(t);
    });
    if (tabs.length > 0)
      return tabs[0];
  }

  function panelAlwaysOnTabToggle() {
    //shouldn't be more than one
    let alwaysOnInPanel = clearAlwaysOn();
    if (alwaysOnInPanel == null) {
      toggleTabAlwaysOn();
      let possibleNext = findLastAccessedInTree(gBrowser.selectedTab);
      if (possibleNext != null) {
        gBrowser.selectedTab = possibleNext;
      }
    } else {
      gBrowser.selectedTab = alwaysOnInPanel;
    }
  }

  function addAlwayOnIndicator(aTab) {
    //adds an indicator on the right end of the tab
    let alwaysOnIndicator = document.createXULElement("image");
    alwaysOnIndicator.setAttribute("class", "tab-always-on");
    let closeButton = aTab.querySelector(".tab-close-button");
    closeButton.after(alwaysOnIndicator);
    alwaysOnIndicator.setAttribute("role", "button");
    alwaysOnIndicator.tooltiptext = "Stop Always On";
    alwaysOnIndicator.setAttribute("tooltiptext", "Stop Always On");
    alwaysOnIndicator.title = "Stop Always On";
    //make clicking on the indicator
    // to stop the always on display
    alwaysOnIndicator.addEventListener("mousedown", (aEvent) => {
      aEvent.preventDefault();
      aEvent.stopPropagation();
      clearAlwaysOn([aTab]);
    });
  }

  function setBrowserAlwaysOn(linkedBrowser, aTab = null) {
    let browserContainer = getClosest(linkedBrowser, ".browserSidebarContainer");
    browserContainer.setAttribute("pinned", "");
    let pref = getPref("alwayOnTab.location");
    if (pref == 1)
      browserContainer.setAttribute("pinned-right", "")
    else
      browserContainer.setAttribute("pinned-left", "")
    if (aTab != null) {
      //loads unloaded tabs, also refreshes the layout if the tab was
      //"unpainted" in the background
      let lastActive = gBrowser.selectedTab;
      gBrowser.selectedTab = aTab;
      gBrowser.selectedTab = lastActive;
      gBrowser.warmupTab(aTab);
    }
    linkedBrowser.style.display = "flex"
    setTimeout(() => {
      linkedBrowser.style.display = ""
    }, 20);
  }

  function toggleTabAlwaysOn(aTab = null) {
    //set a tab to always display
    // CSS rules does it for us
    // here we just set the attributes for them
    // to work
    if (aTab == null)
      aTab = gBrowser.selectedTab;
    if (aTab.hasAttribute("alwaysOn")) {
      //stop tab from always displaying
      clearAlwaysOn([aTab]);
    } else {
      //clear previous always displaying tabs (if they exist)
      clearAlwaysOn();
      //set the attributes
      aTab.setAttribute("alwaysOn", "");
      //Indicator on tab
      addAlwayOnIndicator(aTab);
      setBrowserAlwaysOn(aTab.linkedBrowser, aTab)
    }
  }

  function initAlwaysDisplayTab() {
    //Have a tab always side by side with the active/selected tab

    let elementsCreated = [];

    //Trick the browser to see the tabs with the "alwaysOn"
    // attribute as splitview tabs, so the always displayed
    // tab doesn't get unpainted because it runs in the background.
    // Browser will do this for non selected tabs to save resources
    // splitview tabs are expected from this.
    // AsyncTabSwitcher.shouldDeactivateDocShell
    const proto = Object.getPrototypeOf(gBrowser);
    const originalDesc = Object.getOwnPropertyDescriptor(proto, "splitViewBrowsers");
    if (!originalDesc || typeof originalDesc.get !== "function") {
      console.error("splitViewBrowsers is not a getter on gBrowser");
    } else {
      const originalGet = originalDesc.get;
      Object.defineProperty(gBrowser, "splitViewBrowsers", {
        configurable: true,
        enumerable: true,
        get() {
          try {
            let browsers = originalGet.call(this);
            let alwayOn = this.tabs.filter(t => t.hasAttribute("alwaysOn") && !t.hasAttribute("tabPanel-hidden"));
            if (alwayOn.length > 0) {
              browsers.push(alwayOn[0].linkedBrowser);
            }
            return browsers;

          } catch (error) {
            console.error(error);
          }
          return originalGet.call(this);
        },
      });
    }

    //**********************
    // Add options to set/stop always display, on Tab Context Menu

    let tabContextMenu = document.getElementById("tabContextMenu");
    let alwaysOnContext = document.createXULElement("menuitem");
    elementsCreated.push(alwaysOnContext);
    alwaysOnContext.setAttribute("id", "alwayOn-contextmenu");
    alwaysOnContext.setAttribute("label", "Set Tab to Always Display");
    alwaysOnContext.setAttribute("accesskey", "w");
    alwaysOnContext.setAttribute("custom-context-item", "");
    //Insert in correct position
    let context_position = document.getElementById("context_moveTabToSplitView");
    if (context_position) {
      context_position.after(alwaysOnContext);
    }
    try {
      if (TabContextMenu.MENU_SECTIONS) {
        if (!TabContextMenu.MENU_SECTIONS.classic.tabContextMenu[0].items.includes(("#" + alwaysOnContext.id)))
          TabContextMenu.MENU_SECTIONS.classic.tabContextMenu[0].items.splice(8, 0, ("#" + alwaysOnContext.id));
        if (!TabContextMenu.MENU_SECTIONS.altstructure.tabContextMenu[2].items.includes(("#" + alwaysOnContext.id)))
          TabContextMenu.MENU_SECTIONS.altstructure.tabContextMenu[2].items.splice(2, 0, ("#" + alwaysOnContext.id));
      }
    } catch (error) {
      console.error(error);
    }

    alwaysOnContext.addEventListener("click", (aEvent) => {
      toggleTabAlwaysOn(TabContextMenu.contextTab)
    });

    function updateTabContextMenu(aEvent) {
      if (aEvent.target !== tabContextMenu) return;
      let contextTab = TabContextMenu.contextTab;
      alwaysOnContext.hidden = null;
      if (contextTab.hasAttribute("alwaysOn"))
        alwaysOnContext.setAttribute("label", "Stop Tab from Always Displaying");
      else {
        if (contextTab.splitview != null) {
          alwaysOnContext.hidden = true;
        }
        alwaysOnContext.setAttribute("label", "Set Tab to Always Display");
      }
    }

    tabContextMenu.addEventListener("popupshowing", updateTabContextMenu);
    //*********************
    //Add link menus
    let openInSide = function(aEvent, url) {

      let tabs = gBrowser.tabs.filter(t => t.hasAttribute("alwaysOn") && !t.hasAttribute("tabPanel-hidden"));
      let activeTab = (tabs.length > 0) ? tabs[0] : gBrowser.selectedTab;
      if (!activeTab.hasAttribute("alwaysOn")) {
        toggleTabAlwaysOn(activeTab);
        let newtab = window.gBrowser.addTab(
          url, {
            relatedToCurrent: true,
            inBackground: false,
            triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal(),
          }
        );
      } else {
        let newtab = window.gBrowser.addTab(
          url, {
            openerBrowser: activeTab.linkedBrowser,
            inBackground: false,
            triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal(),
          }
        );
      }
    }

    let menuitem = document.createXULElement('menuitem');
    menuitem.id = 'openLinkInSide';
    menuitem.label = 'Open Link in the Side';
    menuitem.hidden = true;
    menuitem.setAttribute("accesskey", 'e');
    menuitem.addEventListener('command', (aEvent) => openInSide(aEvent, window.gContextMenu.linkURL));
    document.getElementById('context-openlink').insertAdjacentElement('beforebegin', menuitem);

    let contextMenu = document.getElementById('contentAreaContextMenu');
    let contentContext = function(aEvent) {
      let win = aEvent.view;
      let {
        gContextMenu
      } = win;
      menuitem.hidden = true;
      gContextMenu.showItem('openLinkInSide', gContextMenu.onSaveableLink || gContextMenu.onPlainTextLink);
    }
    contextMenu.addEventListener('popupshowing', contentContext);
    //***********

    //Add a draggable separator between the two panels
    // dragging the separator resizes the panels
    let separator = document.createElement("div")
    separator.setAttribute("id", "alwaysOn-separator")
    elementsCreated.push(separator);

    // Also two buttons in the middle of the separator
    let hbox = document.createElement("hbox")

    // One button that switches the two sides position
    let swapButton = document.createXULElement("toolbarbutton")
    swapButton.image = "chrome://global/skin/icons/swap-horizontal-20.svg"
    swapButton.setAttribute("tooltiptext", "Swap sides");
    swapButton.addEventListener("command", () => {
      const left = document.querySelector('#tabbrowser-tabpanels > .browserSidebarContainer[pinned]');
      if (left) {
        if (left.hasAttribute("pinned-left")) {
          left.removeAttribute("pinned-left")
          left.setAttribute("pinned-right", "")
          setPref("alwayOnTab.location", 1);
        } else {
          setPref("alwayOnTab.location", 0);
          left.removeAttribute("pinned-right")
          left.setAttribute("pinned-left", "")
        }
      }
    });
    // Second button stop the always On display
    let closeButton = document.createXULElement("toolbarbutton")
    closeButton.image = "chrome://global/skin/icons/close.svg"
    closeButton.setAttribute("tooltiptext", "Stop Always On Display");
    closeButton.addEventListener("command", () => {
      clearAlwaysOn();
    });

    hbox.appendChild(swapButton);
    hbox.appendChild(closeButton);
    separator.appendChild(hbox);
    const tabbrowserTabbox = document.getElementById("tabbrowser-tabbox");
    tabbrowserTabbox.appendChild(separator);

    //portion of each side (left equals to percent, right equals to 100 - percent)
    let percent = getPref("alwayOnTab.percent");
    //try to restore last saved margins
    if (percent == null || isNaN(percent)) {
      //default
      setPref("alwayOnTab.percent", 50);
      percent = 50;
    }
    // Clamp so panels don't disappear
    percent = parseInt(Math.max(10, Math.min(90, percent)), 10);

    // Dragging the separator will replace the CSS stylesheet that
    // maintains the panels size portions and position
    // Using CSS stylesheet removes the need to set
    // the style everytime the selected tab changes
    // or the alwaysOn tab is removed/replaced
    // at the cost of smoothness when dragging
    let previouStyle = null;
    let isDragging = false;
    let styleSvc = Cc["@mozilla.org/content/style-sheet-service;1"].getService(
      Ci.nsIStyleSheetService
    );

    //cursor style when dragging
    let dragginCSS = `
        body{
            cursor: col-resize!important;
        }
      `
    let draggingStyle = Services.io.newURI(
      `data:text/css;charset=UTF=8,${encodeURIComponent(dragginCSS)}`
    );

    separator.addEventListener('mousedown', (aEvent) => {
      //drag start
      isDragging = true;
      separator.classList.add('dragging');
      styleSvc.loadAndRegisterSheet(draggingStyle, styleSvc.AUTHOR_SHEET);
      aEvent.preventDefault();
      document.addEventListener("mousemove", handleMouseMove, true);
      document.addEventListener("mouseup", handleMouseUp, true);
    });

    let handleMouseMove = function(aEvent) {
      if (!isDragging) return;
      const alwayOnContainer = document.querySelector('#tabbrowser-tabpanels > .browserSidebarContainer[pinned]');
      const rect = tabbrowserTabbox.getBoundingClientRect();
      //Based on window size + mouse position + browser content size
      percent = ((aEvent.clientX - rect.left) / rect.width) * 100;
      // Clamp so panels don't disappear
      percent = parseInt(Math.max(10, Math.min(90, percent)), 10);
      const alwayOnBrowser = alwayOnContainer.querySelector("browser");
      //force refresh layout to match the new margins
      // cause the alwaysOn tab is in the background
      // the other side is the selected tab and will 
      //update by itself
      alwayOnBrowser.style.display = "flex";
      setTimeout(() => {
        //used to force update the sizing
        alwayOnBrowser.style.display = "";
      }, 10);
      //updated rules withe the new sizes/margins
      // will override the default rules
      let customCSS = `
          #tabbrowser-tabpanels:not(:has(.split-view-panel.deck-selected))
          .browserSidebarContainer[pinned-left]:not(.deck-selected){
            width: calc( ${percent + '%'}  - 2px )!important;
          }
          #tabbrowser-tabpanels:not(:has(.split-view-panel.deck-selected))
          .browserSidebarContainer[pinned-right]:not(.deck-selected){
            margin-left:calc( ${percent + '%'} + 2px )!important;
            width:calc( ${(100 - percent) + '%'} - 2px )!important;
          }
          #alwaysOn-separator{
            left:calc( ${percent + '%'} - 2px)!important;
          }
          #tabbrowser-tabpanels:has(>.browserSidebarContainer[pinned-left]:not([deck-selected])) .browserSidebarContainer:not([pinned],.split-view-panel){
            margin-left:calc( ${percent + '%'} + 2px )!important;
            width:calc( ${(100 - percent) + '%'} - 2px )!important;
          }
          #tabbrowser-tabpanels:has(>.browserSidebarContainer[pinned-right]:not([deck-selected])) .browserSidebarContainer:not([pinned],.split-view-panel){
            width: calc( ${percent + '%'}  - 2px )!important;
          }
    `
      let styleURI = Services.io.newURI(
        `data:text/css;charset=UTF=8,${encodeURIComponent(customCSS)}`
      );
      styleSvc.loadAndRegisterSheet(styleURI, styleSvc.AGENT_SHEET);

      if (previouStyle) {
        //remove previous stylesheet
        try {
          styleSvc.unregisterSheet(previouStyle, styleSvc.AGENT_SHEET);
        } catch (error) {
          console.error(error);
        }
      }
      previouStyle = styleURI;
    };

    let handleMouseUp = function(aEvent) {
      if (!isDragging) return;
      //dragging ends
      isDragging = false;
      separator.classList.remove('dragging');
      styleSvc.unregisterSheet(draggingStyle, styleSvc.AUTHOR_SHEET);
      document.removeEventListener("mousemove", handleMouseMove, true);
      document.removeEventListener("mouseup", handleMouseUp, true);
      //save the new margins 
      setPref("alwayOnTab.percent", percent);
    };

    // The CSS rules that make this possible
    let alwaysOnCSS = `
    #alwaysOn-separator {
        width: 4px;
        background: color-mix(in srgb, var(--panel-border-color), transparent 90%);
        z-index: 4;
        position: absolute;
        height: 100%;
        left: calc( ${percent + '%'} - 2px );
        display: none!important;
        visibility: visible;
        cursor: col-resize;
    }
    #alwaysOn-separator hbox {
        align-self: center;
        display: flex;
        flex-flow: column;
        justify-content: center;
        align-items: center;
        cursor: pointer;
        gap: 12px;
        position: absolute;
        top: 40%;
        transition: all 0.15s ease-in-out;
        height: 100px;
        width: 38px;
        left: -20px;
        border-radius: 15px;
        border: 2px solid color-mix(in srgb, var(--panel-border-color), transparent 80%);
        background-color: color-mix(in srgb, var(--lwt-accent-color,var(--toolbox-background-color)), transparent 50%);
        transform: scaleX(0.2) scaleY(0.9);
    }
    #alwaysOn-separator:hover hbox {
        border: 2px solid color-mix(in srgb, var(--panel-border-color), transparent 50%);
        background-color: color-mix(in srgb, var(--lwt-accent-color,var(--toolbox-background-color)), transparent 20%);
        opacity: 0.9;
        transform: scaleX(1) border: 2px solid var(--panel-border-color);
    }
    #alwaysOn-separator toolbarbutton {
        width: 28px!important;
        height: 28px!important;
    }
    #alwaysOn-separator hbox .toolbarbutton-icon {
        width: 0!important;
        transition: all 0.15s ease-in-out;
    }
    #alwaysOn-separator:hover hbox .toolbarbutton-icon {
        width: 30px!important;
    }
    #alwaysOn-separator toolbarbutton:hover {
        background: color-mix(in srgb, var(--panel-border-color), transparent 50%)!important;
    }
    #alwaysOn-separator hbox toolbarbutton {
        position: relative;
        appearance: auto !important;
        fill:  var(--toolbarbutton-icon-fill);
        -moz-context-properties: fill, stroke!important;
        background: transparent;
    }
    .tab-always-on {
        width: 20px;
        height: 20px;
        background-color: light-dark(white,black);
        background-image: url("chrome://browser/skin/split-view-left-16.svg")!important;
        transform: scaleX(-1);
        background-repeat: no-repeat;
        background-position: center;
        -moz-context-properties: fill, stroke!important;
        fill: light-dark(black,white);
        border-radius: 30px;
        margin-right: 4px;
        align-self: center;
        min-width: 0;
        &:hover {
          color: var(--button-text-color-ghost-hover);
          background-color: var(--button-background-color-ghost-hover);
          outline-color: var(--tab-close-button-border-color-hover);
        }
    }
    #tabbrowser-tabs[orient="vertical"]:not([expanded]){
      .tab-always-on{
        display:none;
      }
    }

    #tabbrowser-tabs[orient="vertical"][expanded]
    tab[alwaysOn][pinned] {
       & .tab-content {
         contain: content!important;
       }
     }

    tab[alwaysOn][pinned] .tab-icon-stack{
      background-image: url("chrome://browser/skin/split-view-left-16.svg")!important;
      border-bottom: 3px solid rgba(255, 255, 255, 0.9)!important;
    }
    tab[alwaysOn][pinned] .tab-icon-stack{
      border-bottom: 3px solid rgba(255, 255, 255, 0.9)!important;
    }
    #tabbrowser-tabs[orient="horizontal"] tab[alwaysOn] .tab-content {
      border-bottom: 3px solid rgba(255, 255, 255, 0.9)!important;
    }
    #tabbrowser-tabs[orient="vertical"]:not([expanded]) tab[alwaysOn] .tab-content {
      border-left: 3px solid light-dark(black,rgba(255, 255, 255, 0.9))!important;
    }
    #tabbrowser-tabs[orient="vertical"] tab[alwaysOn]:not([pinned]) .tab-content {
      border-right: 3px solid light-dark(black,rgba(255, 255, 255, 0.9))!important;
    }
    #tabbrowser-tabbox:has(.browserSidebarContainer[pinned]:not(.deck-selected)):not(:has(.split-view-panel.deck-selected)) #alwaysOn-separator {
        display: block!important;
    }
    #alwaysOn-separator:hover, #alwaysOn-separator.dragging {
        background: #c9a;
    }
    #tabbrowser-tabpanels:not(:has(.split-view-panel.deck-selected)) .browserSidebarContainer[pinned]:not(.deck-selected) {
        z-index: 3!important;
        visibility: visible!important;
        -moz-subtree-hidden-only-visually: 0!important;
        visibility: inherit;
        position: absolute!important;
        .browserContainer{
          border-radius: var(--content-area-start-radius, var(--border-radius-medium)) !important;
        }
    }
    #tabbrowser-tabpanels:not(:has(.split-view-panel.deck-selected))
    .browserSidebarContainer[pinned-left]:not(.deck-selected){
      width: calc( ${percent + '%'}  - 2px );
    }
    #tabbrowser-tabpanels:not(:has(.split-view-panel.deck-selected))
    .browserSidebarContainer[pinned-right]:not(.deck-selected){
      margin-left:calc( ${percent + '%'} + 2px );
      width:calc( ${(100 - percent) + '%'} - 2px );
    }
    #tabbrowser-tabpanels:has(>.browserSidebarContainer[pinned-left]:not([deck-selected])) .browserSidebarContainer:not([pinned],.split-view-panel){
      margin-left:calc( ${percent + '%'} + 2px );
      width:calc( ${(100 - percent) + '%'} - 2px );
      .browserContainer{
        border-radius: var(--content-area-start-radius, var(--border-radius-medium)) !important;
      }
    }
    #tabbrowser-tabpanels:has(>.browserSidebarContainer[pinned-right]:not([deck-selected])) .browserSidebarContainer:not([pinned],.split-view-panel){
      width: calc( ${percent + '%'}  - 2px );
    }
   `
    let alwaysOnStyleURI = Services.io.newURI(
      `data:text/css;charset=UTF=8,${encodeURIComponent(alwaysOnCSS)}`
    );
    styleSvc.loadAndRegisterSheet(alwaysOnStyleURI, styleSvc.AGENT_SHEET);

    return [elementsCreated];
  }

  window.mediaControl = {

    createPlayPauseButton: function(tab) {
      //play/pause button next to audio mute button
      //if exists return it
      if (tab._mediaButton) return tab._mediaButton;

      const button = document.createXULElement("image");
      button.className = "tab-media-button";
      button.setAttribute("role", "button");
      //button evene
      this.attachPlayPauseHandlers(button, tab);
      tab._mediaButton = button;
      return button;
    },

    attachPlayPauseHandlers: function(button, aTab) {
      let startX = 0,
        startY = 0;
      let moved = false;
      let tracking = false;

      // Make the button clickable without selecting
      // the tab, but also let it pass drag events
      // same as audio button on tabs.

      //capture mousedown
      button.addEventListener("mousedown", aEvent => {
        if (aEvent.button !== 0) return;
        startX = aEvent.clientX;
        startY = aEvent.clientY;
        moved = false;
        tracking = true;
        aEvent.stopPropagation();
      }, true);

      // Detect movement (dragging)
      const handleMouseMove = aEvent => {
        if (!tracking) return;
        if (Math.abs(aEvent.clientX - startX) > 4 || Math.abs(aEvent.clientY - startY) > 4) {
          moved = true;
        }
      };

      // Mouse up 
      const handleMouseUp = aEvent => {
        if (!tracking) return;
        tracking = false;
        window.removeEventListener("mousemove", handleMouseMove, true);
        window.removeEventListener("mouseup", handleMouseUp, true);

        // If the pointer moved enough => it was a drag, do nothing
        if (moved) return;

        // Pure click => run play/pause
        aEvent.stopPropagation();
        aEvent.preventDefault();

        const browser = aTab.linkedBrowser;
        if (!browser) return;

        // get media controller
        const mediaController = browser?.browsingContext?.mediaController;

        //Collapsed tree root with playing child(ren)
        // pause every child
        if (aTab.getAttribute("mediaPlaying") == "playingChild") {
          let nextTab = getNextTab(aTab);
          let treeDepth = getTreeDepth(aTab);
          while (nextTab) {
            let nextTabTreeDepth = getTreeDepth(nextTab);
            if (nextTabTreeDepth == null || nextTabTreeDepth <= treeDepth) {
              break;
            }
            if (nextTab.mediaChangeController != null) {
              nextTab.mediaChangeController.pause("user");
            }
            nextTab = getNextTab(nextTab);
          }
          //Pause root too
          if (mediaController.isPlaying) {
            mediaController.pause("user");
          }
        } else {
          //No collapsed root tab
          // toggle playing state
          if (mediaController.isPlaying) {
            mediaController.pause("user");
          } else {
            mediaController.play();
          }
        }
        //remove dot on favicon (tab not selected after location changed )
        aTab.removeAttribute("titlechanged");
        // // refresh icon XXXX NO NEEDED
        // listener will update the icon
        // setTimeout(() => updateMediaIcon(aTab), 120);
      };

      button.addEventListener("mousedown", () => {
        window.addEventListener("mousemove", handleMouseMove, true);
        window.addEventListener("mouseup", handleMouseUp, true);
      }, true);
    },

    insertButton: function(aTab) {
      const button = this.createPlayPauseButton(aTab);
      if (button == null)
        return;
      // Insert as sibling of the real mute/play button
      const audioButton = aTab.querySelector(".tab-audio-button");
      if (audioButton && audioButton.parentNode && !button.parentNode) {
        audioButton.parentNode.insertBefore(button, audioButton);
      } else if (!button.parentNode) {
        // Fallback placement
        const stack = aTab.querySelector(".tab-icon-stack") || aTab.querySelector(".tab-content");
        if (stack) stack.appendChild(button);
      }
    },

    updateFromChildrenPlaybackStatus: function(aTab) {

      let mediaController = aTab.mediaChangeController;
      let forced;
      let nextTab = getNextTab(aTab);
      let treeDepth = getTreeDepth(aTab);

      while (nextTab) {
        let nextTabTreeDepth = getTreeDepth(nextTab);
        if (nextTabTreeDepth == null || nextTabTreeDepth <= treeDepth) {
          break;
        }
        if (nextTab.mediaChangeController != null && nextTab.mediaChangeController.isAnyMediaBeingControlled &&
          nextTab.mediaChangeController.isPlaying) {
          //a child is playing, update the attribute
          aTab.setAttribute("mediaPlaying", "playingChild");
          // no need to check for others
          return;
        }
        nextTab = getNextTab(nextTab);
      }
      //no child is playing, check own state
      if (mediaController != null && mediaController.isAnyMediaBeingControlled) {
        if (mediaController.isPlaying) {
          aTab.setAttribute("mediaPlaying", "playing");
        } else {
          aTab.setAttribute("mediaPlaying", "paused");
        }
      } else {
        this.removeMediaPlaying(aTab);
      }
    },

    setMediaPlaying: function(aTab, state, forced = false) {

      let twistedRoots = getAllTwistedRoots(aTab);
      if (state) {
        //if the tab has any hidden childs that are currently playing
        // keep the child state on top
        if (forced || aTab.getAttribute("mediaPlaying") != "playingChild") {
          aTab.setAttribute("mediaPlaying", "playing");
        }
        //if the tab is collapsed, show the state on the collapsed tree roots
        // might be many (a collapsed tree inside a collapsed tree ...)
        twistedRoots.forEach(function(root) {
          root.setAttribute("mediaPlaying", "playingChild");
        }, this);
      } else {
        //don't show as paused if it has a collapsed child playing
        if (forced || aTab.getAttribute("mediaPlaying") != "playingChild") {
          aTab.setAttribute("mediaPlaying", "paused");
        }
        //media paused, remove  the pause  button in parents
        twistedRoots.forEach(function(root) {
          if (root != null && root.getAttribute("mediaPlaying") == "playingChild") {
            //WARNING CHECK FOR INFINITY LOOP
            // check if no other child are playing 
            // else if root has its own playback show it instead
            // else remove the button
            this.updateFromChildrenPlaybackStatus(root);
            // this.setMediaPlaying(root, root.mediaChangeController.isPlaying, true);
          }
        }, this);
      }
    },

    removeMediaPlaying: function(aTab, forced = false) {
      //makes the button not show (CSS attribute rule check)
      aTab.removeAttribute("mediaPlaying");
      //If the tab is hidden update the roots too
      let twistedRoots = getAllTwistedRoots(aTab);
      twistedRoots.forEach(function(root) {
        if (root != null && root.getAttribute("mediaPlaying") == "playingChild") {
          // check if no other child are playing 
          // else if root has its own playback show it instead
          // else remove the button
          this.updateFromChildrenPlaybackStatus(root);
        }
      }, this);
    },

    toggleMediaButton: function(aTab, mediaController, forced = false) {

      if (mediaController == null) {
        // mediaController = aTab?.linkedBrowser?.browsingContext?.mediaController;
        mediaController = aTab.mediaChangeController;
      }
      // is there any controllable media?
      if (mediaController != null && mediaController.isAnyMediaBeingControlled) {
        this.setMediaPlaying(aTab, mediaController.isPlaying, forced);
      } else {
        // no => remove button
        this.removeMediaPlaying(aTab);
      }
      clearTimeout(aTab.mediaCheckTimer);
      aTab.mediaCheckTimer = setTimeout(() => {
        //check again in a while, cause the controller might not be updated
        // to the correct values
        if (aTab.mediaChangeController == null || !aTab.mediaChangeController?.isAnyMediaBeingControlled) {
          this.removeMediaPlaying(aTab);
        } else {
          this.setMediaPlaying(aTab, aTab.mediaChangeController.isPlaying, forced);
        }
      }, 1000);
    },

    checkMediaInAWhile: function(aTab, mediaController) {
      clearTimeout(aTab.mediaCheckTimer);
      aTab.mediaCheckTimer = setTimeout(() => {
        this.toggleMediaButton(aTab, mediaController);
      }, 300);
    },

    registerMediaChangeHandler: function(aTab) {

      if (!aTab || aTab.closing) return;

      this.unregisterMediaChangeHandler(aTab);

      let mediaController;

      if (aTab.linkedBrowser != null && aTab.linkedBrowser.browsingContext != null)
        mediaController = aTab.linkedBrowser.browsingContext.mediaController;

      if (mediaController == null) {
        return;
      }
      // The funcion that runs on any change
      aTab.mediaChangeHandler = (aEvent) => {
        // make sure the button on tab is insterted
        const button = this.createPlayPauseButton(aTab);
        // will run after a while to give time for the
        // controller to initialize and to not change the
        // state for micro-time changes 
        // change this to window.mediaControl
        this.checkMediaInAWhile(aTab, mediaController);
      };
      // monitor playback changes
      aTab.mediaChangeController = mediaController;
      aTab.mediaChangeController.addEventListener(
        "playbackstatechange",
        aTab.mediaChangeHandler
      );
      // close
      aTab.mediaChangeController.addEventListener(
        "deactivated",
        aTab.mediaChangeHandler
      );
      // The built-inc controller doesn't work correctly
      // it will show no media being controller if the 
      // media has no sound or is muted in its player
      // so for media that start with no sound it will
      // so that they are not controlled, but if later
      // the audio changes it will show they are controlled.
      // So we monitor this too, to restore the button when 
      // the sound comes back/starts. 
      aTab.mediaChangeController.addEventListener(
        "audiblechange",
        aTab.mediaChangeHandler
      );
    },

    unregisterMediaChangeHandler: function(aTab) {
      //remove listeners
      if (aTab.mediaChangeController != null) {
        aTab.mediaChangeController.removeEventListener(
          "playbackstatechange",
          aTab.mediaChangeHandler
        );
        aTab.mediaChangeController.removeEventListener(
          "deactivated",
          aTab.mediaChangeHandler
        );
        aTab.mediaChangeController.removeEventListener(
          "audiblechange",
          aTab.mediaChangeHandler
        );
      }
      aTab.mediaChangeHandler = null;
      aTab.mediaChangeController = null;
      //remove icon on tab
      this.removeMediaPlaying(aTab);
    },

    attachToTab: async function(aTab) {
      this.insertButton(aTab);
      if (aTab.linkedBrowser != null && aTab.linkedPanel != null) {
        this.registerMediaChangeHandler(aTab);
        this.toggleMediaButton(aTab, null);
      }
    },

    attachToExistingTabs: async function() {
      // Don't let this block the execution
      // if it fails/stuck in some tab
      for (let tab of gBrowser.tabs) {
        await this.attachToTab(tab);
      }
    },

    releaseTab: async function(aTab) {
      this.unregisterMediaChangeHandler(aTab);
      let mediaButon = aTab.querySelector(".tab-media-button");
      if (mediaButon) {
        mediaButon.remove();
      }
    },


    releaseExistingTabs: async function() {
      for (let tab of gBrowser.tabs) {
        await this.releaseTab(tab);
      }
    },

    handleEvent: function(aEvent) {

      switch (aEvent.type) {
        case "TabOpen": {
          this.insertButton(aEvent.target);
          this.toggleMediaButton(aEvent.target, null);
          break;
        }
        case "TabBrowserInserted":
        case "TabRemotenessChange": {
          this.registerMediaChangeHandler(aEvent.target);
          break;
        }
        case "TabBrowserDiscarded":
        case "TabClose": {
          this.unregisterMediaChangeHandler(aEvent.target);
          break;
        }
        case "unload": {
          gBrowser.tabs.forEach(this.unregisterMediaChangeHandler, this);
          break;
        }
      }
    },

    attachTabMediaListeners: function() {
      //insert media control button on every tab that opens
      // it will stay hidden while no media is controlled
      gBrowser.tabContainer.addEventListener("TabOpen", this);
      //also in any existing tabs
      this.attachToExistingTabs();

      //monitor for media playback on every document
      gBrowser.tabContainer.addEventListener("TabBrowserInserted", this);
      gBrowser.tabContainer.addEventListener("TabRemotenessChange", this);
      gBrowser.tabContainer.addEventListener("TabClose", this);
      gBrowser.tabContainer.addEventListener("TabBrowserDiscarded", this);
      //window close => unregister to not interfere
      gBrowser.documentGlobal.addEventListener("unload", this, {
        once: true
      });
    },

    unregisterTabMediaListeners: function() {
      this.releaseExistingTabs();
      gBrowser.tabContainer.removeEventListener("TabOpen", this);
      gBrowser.tabContainer.removeEventListener("TabBrowserInserted", this);
      gBrowser.tabContainer.removeEventListener("TabRemotenessChange", this);
      gBrowser.tabContainer.removeEventListener("TabClose", this);
      gBrowser.tabContainer.removeEventListener("TabBrowserDiscarded", this);
      gBrowser.documentGlobal.removeEventListener("unload", this, {
        once: true
      });
    },
  }

  function personalToolbarAdjuster() {
    // updates the CSS varible to move the Personaltoolbar next
    // to the sidebar
    const sidebarContainer = document.getElementById("sidebar-container");
    let w = tryToGetComputedStyle(sidebarContainer, "width", 0);
    document.documentElement.style.setProperty("--sidebar-width", w + "px");
    const observer = new ResizeObserver(entries => {
      const w = entries[0].contentRect.width;
      document.documentElement.style.setProperty("--sidebar-width", w + "px");
    });
    observer.observe(sidebarContainer);
  }

/************************************************************/
/*************        Auto-update segment       *************/
/************************************************************/

  // --- Configuration ---
  const PUBLIC_KEY_ARMOR = `-----BEGIN PGP PUBLIC KEY BLOCK-----\n\nmDMEaskRvhYJKwYBBAHaRw8BAQdA8p/jl6OdOx4YRktpHy9svqQHw5UQRqkN5Hnk\niJA44gW0GkFUIDxlcmV2dXNAcHJvdG9ubWFpbC5jb20+iLUEExYKAF0WIQQdaCRD\ndbjEzTbkYR1Zsf22HcbyPAUCaskRvhsUgAAAAAAEAA5tYW51MiwyLjUrMS4xMiwy\nLDECGwMFCQPCZwAFCwkIBwICIgIGFQoJCAsCBBYCAwECHgcCF4AACgkQWbH9th3G\n8jyFWQEA8awdoMS//VtqEHN06kzby5b+xnB20xY4tLV7ZqVUTeYA/26Ja0+loP5W\n5tnZucEOhY6gGYP/YDNHXQNNh7xVZtID\n=nTuS\n-----END PGP PUBLIC KEY BLOCK-----\n`;

  let updateCheckInterval = null;

  let updateStatus = {
    // shared state for UI
    // idle | checking | available | updated | error | uptodate
    state: "idle",
    message: "",
    remoteVer: null,
    firstStartCompleted: false,
  };

  let updateUIElements = {
    // filled when settings page is open
    label: null,
    button: null
  };

  function startAutoUpdateChecker(enable = true) {
    //observer toggle onEnable calls with this) 
    // stop any existing timer first
    stopAutoUpdateChecker();
    // fire once immediately on autoUpdate toggle
    // it is already fired in startup elsewhere
    // so don't fire it then
    if (updateStatus.firstStartCompleted)
      checkAndVerifyUpdate();
    // then every 20 minutes
    updateCheckInterval = setInterval(() => {
      checkAndVerifyUpdate();
    }, 20 * 60 * 1000);
  }

  function stopAutoUpdateChecker() {
    if (updateCheckInterval != null) {
      clearInterval(updateCheckInterval);
      updateCheckInterval = null;
    }
  }

  function setUpdateStatus(state, message = "", remoteVer = null) {
    try {
      updateStatus.state = state;
      updateStatus.message = message;
      updateStatus.remoteVer = remoteVer;
      // live-update the settings UI if it is currently open
      if (updateUIElements.label) {
        const label = updateUIElements.label;
        label.textContent = "";
        const text = document.createElement("span");
        text.textContent = message;
        label.appendChild(text);

        if ((state === "updated" || state === "available") &&
          updateStatus.fromVer && updateStatus.toVer) {
          const link = document.createElement("a");
          link.href = "#";
          link.textContent = "(Changelog)";
          link.style.cssText = "margin-left:6px; cursor:pointer; text-decoration:underline;";
          link.addEventListener("click", (aEvent) => {
            aEvent.preventDefault();
            openChangelog(updateStatus.fromVer, updateStatus.toVer);
          });
          label.appendChild(link);
        }
      }
      if (updateUIElements.button) {
        const button = updateUIElements.button;
        if (state === "updated") {
          button.innerText = "Click to Restart Browser to apply Update";
          button.disabled = false;
        } else if ((state === "available" || state === "changelog") && getPref("treeTabs.update.autoUpdate") === false) {
          button.innerText = "Update to new version";
          button.disabled = false;
        } else {
          button.innerText = "Check for new version";
          button.disabled = (state === "checking");
        }
      }
    } catch (error) {
      console.error(error);
    }
  }

  async function checkAndVerifyUpdate(forceApply = false) {
    try {
      setUpdateStatus("checking", "Checking for updates…");
      // Find where local script file is stored
      // (if the file is renamed or in unknown location
      //  the update won't happen)
      const chromeDir = FileUtils.getDir("UChrm", []); // profile/chrome/

      const scriptInChrome = chromeDir.clone();
      scriptInChrome.append(SCRIPT_FILENAME);

      // Try every possible casing of the "js" folder
      // Linux support
      const jsVariants = ["JS", "js", "Js", "jS"];
      let scriptInChromeJs;

      for (const name of jsVariants) {
        const dir = chromeDir.clone();
        dir.append(name);
        if (dir.exists() && dir.isDirectory()) {
          const candidate = dir.clone();
          candidate.append(SCRIPT_FILENAME);
          if (candidate.exists()) {
            scriptInChromeJs = candidate;
            break;
          }
        }
      }

      // Check if the script exists in the chrome folder
      // or chrome/JS folder, if not return
      if (!scriptInChrome.exists() && scriptInChromeJs == null) {
        setUpdateStatus("error", SCRIPT_FILENAME + " not found on local machine.");
        return;
      }
      // read the local file current version
      const localVer = await getLocalVersion();
      if (localVer == null) {
        setUpdateStatus("error", "Failed getting local version.");
        return;
      }

      let insider = false;

      // Update file and signature url
      //  make it parse @updateURL  ?
      let scriptURL = `https://github.com/${REPO}/releases/latest/download/${SCRIPT_FILENAME}`;
      let sigURL = `${scriptURL}.asc`;

      if (getPref("treeTabs.update.insiderVersions") === true) {
        insider = true;
        scriptURL = `https://raw.githubusercontent.com/${REPO}/main/${SCRIPT_FILENAME}`;
        sigURL = scriptURL;
      }

      // Fetch script file + signature
      const [remoteScript, signatureArmored] = await Promise.all([
        fetchText(scriptURL),
        fetchText(sigURL),
      ]);

      // const remoteBranch = remoteScript.match(/^\/\/\s*@branch\s+(.+)$/mi)?.[1]?.trim();


      // Version comparison (local and remote)
      const remoteVer = remoteScript.match(/^\/\/\s*@version\s+(.+)$/mi)?.[1]?.trim();
      if (remoteVer == null) {
        setUpdateStatus("error", "Failed getting remote version");
        console.error("Failed getting remote version");
        return;
      }
      // Get browser version
      // this works with forks too
      const currentBrowserVersion = (AppConstants.MOZ_APP_NAME == "firefox") ? AppConstants.MOZ_APP_VERSION : Services.appinfo.version;
      // Get remote supported browser version
      const remoteMinimumBrowserVersion = remoteScript.match(/^\/\/\s*@supports\s+(.+)$/mi)?.[1]?.trim();
      // greater or equal
      const browserOk = !remoteMinimumBrowserVersion ||
        isNewVersion(currentBrowserVersion, remoteMinimumBrowserVersion, true);

      const versionOk = isNewVersion(remoteVer, localVer);

      if (!versionOk) {
        // no update available => return
        setUpdateStatus("uptodate", "You have the latest available version. (v" + localVer + ")");
        return;
      }

      if (!browserOk) {
        setUpdateStatus("uptodate", "Your browser version doesn't support the latest NTT version (Update to FF " + remoteMinimumBrowserVersion + ").");
        return;
      }

      // New supported version is available
      //  try to update but first verify signature
      const auto = getPref("treeTabs.update.autoUpdate") === true;
      if (!forceApply && !auto) {
        updateStatus.fromVer = localVer;
        updateStatus.toVer = remoteVer;
        setUpdateStatus("available",
          "New version available: v" + remoteVer + " (current: v" + localVer + ")",
          remoteVer);
        return;
      }
      if (!insider) {
        // Load OpenPGP.js
        const openpgp = await loadOpenPgp();
        // Read public key 
        const publicKey =
          await openpgp.readKey({
            armoredKey: PUBLIC_KEY_ARMOR
          });

        // Check signature
        // throws error if check fails
        const message = await openpgp.createMessage({
          text: remoteScript
        });
        const signature = await openpgp.readSignature({
          armoredSignature: signatureArmored
        });
        const verificationResult = await openpgp.verify({
          message,
          signature,
          verificationKeys: publicKey
        });
        const {
          verified,
          keyID
        } = verificationResult.signatures[0];
        await verificationResult.signatures[0].verified;
        // Verified successfully
      }

      // overwrite the local script file
      // in correct path
      let scriptPath = scriptInChrome.exists() ? scriptInChrome.path : scriptInChromeJs.path;
      await IOUtils.writeUTF8(scriptPath, remoteScript);

      // keep for changelog link
      updateStatus.fromVer = localVer;
      updateStatus.toVer = remoteVer;

      setUpdateStatus(
        "updated",
        "Updated to v" + remoteVer + ". Browser restart required. ",
        remoteVer
      );

    } catch (error) {
      console.error("Update verification failed:", error);
      setUpdateStatus("error", "Failed: " + (error.message || error));
      // No install
    }
  }

  /*** Updating Helper functions ***/

  async function fetchText(url) {
    // Helper: download text
    const res = await fetch(url, {
      cache: "no-store"
    });

    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.text();
  }

  function isNewVersion(remote, local, acceptEqual = false) {
    //args in format 1.0.0.0
    //return true only if remote version is greater than local
    if (!remote || !local) return false;
    if (remote === local) return false;

    // clean the strings
    const clean = v => String(v)
      .trim()
      .replace(/^[vV]/, "") // remove leading v
      .replace(/[-+].*$/, ""); // remove trailing

    const r = clean(remote).split(".").map(n => parseInt(n, 10) || 0);
    const l = clean(local).split(".").map(n => parseInt(n, 10) || 0);
    const len = Math.max(r.length, l.length);

    for (let i = 0; i < len; i++) {
      const rv = r[i] || 0;
      const lv = l[i] || 0;
      if (rv > lv) return true;
      if (rv < lv) return false;
    }
    // equal
    if (acceptEqual)
      return true;
    return false;
  }

  async function getLocalVersion() {
    // get the current script file URI
    let scriptURI = Components.stack.caller.filename;
    // Some loaders give chrome://… – convert if necessary
    if (scriptURI.startsWith("chrome://")) {
      try {
        const chromeReg = Cc["@mozilla.org/chrome/chrome-registry;1"]
          .getService(Ci.nsIChromeRegistry);
        scriptURI = chromeReg.convertChromeURL(Services.io.newURI(scriptURI)).spec;
      } catch (error) {
        console.error(error);
      }
    }
    const code = await (await fetch(scriptURI)).text();
    const match = code.match(/^\/\/\s*@version\s+(.+)$/mi);
    return match ? match[1].trim() : null;
  }

  async function loadOpenPgp(force = false) {
    // Loads OpenPGP.js
    // check if cached version exist if no try to download.

    // no need to reload if already loaded once
    if (globalThis.openpgp) return globalThis.openpgp;

    const OPENPGP_URL = "https://cdn.jsdelivr.net/npm/openpgp@6.3.2/dist/openpgp.min.js";
    const OPENPGP_SHA384 = "Q6tBjZrAPJTIxj5F9KxCni/T9dTGDsXfi4U7aBZOl+3zPHpzU6gKcyKzAhs8Xeoa";
    const chromeDir = FileUtils.getDir("UChrm", []); // profile/chrome/
    const cachePath = PathUtils.join(chromeDir.path, "openpgp.min.js");

    // Check if the file exists on disk
    let needsDownload = true;
    if (!force) {
      try {
        const info = await IOUtils.stat(cachePath);
        if (info.size > 0) {
          needsDownload = false;
        }
      } catch (error) {
        console.error(error);
      }
    }
    if (force || needsDownload) {
      const res = await fetch(OPENPGP_URL, {
        cache: "no-store"
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const code = await res.text();
      const digest = await crypto.subtle.digest("SHA-384", new TextEncoder().encode(code));
      const digestB64 = btoa(String.fromCharCode(...new Uint8Array(digest)));
      if (digestB64 !== OPENPGP_SHA384) {
        throw new Error("[OpenPGP] Integrity check failed: downloaded script hash mismatch");
      }
      await IOUtils.writeUTF8(cachePath, code);
    }

    // Register a temporary resource:// alias -----
    const resProto = Services.io
      .getProtocolHandler("resource")
      .QueryInterface(Ci.nsIResProtocolHandler);

    const alias = "openpgp-lib-" + Date.now(); // unique name
    const fileURI = Services.io.newFileURI(chromeDir);
    resProto.setSubstitution(alias, fileURI);

    const scriptURL = `resource://${alias}/openpgp.min.js`;
    try {
      // Load via the trusted resource: URL -----
      Services.scriptloader.loadSubScript(scriptURL, globalThis);
    } catch (error) {
      if (needsDownload == false) {
        // error occurred when using the cached version
        // force download and retry  
        console.warn("[OpenPGP] Error with local version" + error);
        return loadOpenPgp(true);
      }
    } finally {
      // Clean up the temporary mapping
      resProto.setSubstitution(alias, null);
    }

    if (!globalThis.openpgp) {
      throw new Error("loading openpgp failed");
    }

    return globalThis.openpgp;
  }

  // removes v for vN.N.N
  // or removes v. from v.N.N.N and add 0.
  function normalizeRepoVersion(raw) {
    if (!raw) return null;
    let s = String(raw).trim();
    const mDot = s.match(/^v\.(\d+(?:\.\d+)*)/i);
    if (mDot) {
      const rest = mDot[1];
      // v.N1.N2.N3 => 0.N1.N2.N3
      return "0." + rest;
    }
    // script / normal: "v0.3.6.6" or "0.3.6.6"
    s = s.replace(/^[vV]/, "");
    return s;
  }

  function extractVersionFromCommitTitle(title) {
    if (!title) return null;
    // find vNumber.Number or V.Number.Number
    // prefer v.N.N.N then vN.N.N
    let m = title.match(/\bv\.(\d+(?:\.\d+)*)\b/i);
    if (m) return normalizeRepoVersion("v." + m[1]);
    m = title.match(/\bv(\d+\.\d+(?:\.\d+)*)\b/i);
    if (m) return normalizeRepoVersion(m[1]);
    return null;
  }

  // Compare normalized versions: a > b
  function versionGreater(a, b) {
    return isNewVersion(a, b, false);
  }

  function versionGte(a, b) {
    return a === b || isNewVersion(a, b, false);
  }

  // commit details
  // return the content of each section (Added,Changed.Fixed)
  // and  un-categorized lines 
  function parseCommitBody(body) {
    const sections = {
      Added: [],
      Changed: [],
      Fixed: [],
      other: []
    };
    if (!body || !body.trim()) return sections;

    const lines = body.split(/\r?\n/);
    let current = "other";
    for (let line of lines) {
      const h = line.match(/^\s*(Added|Changed|Fixed)\s*:?\s*$/i);
      if (h) {
        current = h[1].charAt(0).toUpperCase() + h[1].slice(1).toLowerCase();
        if (current === "Added" || current === "Changed" || current === "Fixed") {
          /* ok */
        } else current = "other";
        continue;
      }
      const bullet = line.replace(/^\s*[-*•]\s*/, "").trim();
      if (!bullet) continue;
      if (sections[current]) sections[current].push(bullet);
      else sections.other.push(bullet);
    }
    return sections;
  }

  async function fetchCommitsForChangelog(fromVer, toVer) {
    // Only commits that touch the main script file
    const api =
      `https://api.github.com/repos/${REPO}/commits` +
      "?path=" + encodeURIComponent(SCRIPT_FILENAME) +
      "&sha=main&per_page=100";

    const res = await fetch(api, {
      cache: "no-store",
      headers: {
        Accept: "application/vnd.github+json",
        "User-Agent": "NativeTreeTabs-Updater"
      }
    });
    if (!res.ok) throw new Error("GitHub API HTTP " + res.status);
    const list = await res.json();
    if (!Array.isArray(list)) throw new Error("Unexpected GitHub response");

    const fromN = normalizeRepoVersion(fromVer);
    const toN = normalizeRepoVersion(toVer);

    const entries = [];
    for (const c of list) {
      const fullMsg = (c.commit && c.commit.message) || "";
      const lines = fullMsg.split(/\r?\n/);
      let title = (String(lines[0]) || "").trim();

      const body = lines.slice(1).join("\n").trim();
      const ver = extractVersionFromCommitTitle(title);
      title = title.replace(/^v[\d.]*\s*/, '');
      title = title.charAt(0).toUpperCase() + title.slice(1);
      // Keep commits with version in (fromN, toN]
      if (!ver) continue;

      const newerThanLocal = versionGreater(ver, fromN);
      if (!newerThanLocal) {
        //reached older version, stop the loop 
        break;
      }

      const notNewerThanRemote = !versionGreater(ver, toN);
      if (!notNewerThanRemote) continue;

      if (!versionGte(toN, ver)) continue; // ver > toVer => skip
      if (!versionGreater(ver, fromN) && ver !== fromN) {
        // ver <= fromVer: only keep if strictly greater than from
        if (!versionGreater(ver, fromN)) continue;
      }

      entries.push({
        version: ver,
        title,
        body,
        date: (c.commit && c.commit.author && c.commit.author.date) || c.commit?.committer?.date || "",
        sha: c.sha ? c.sha.slice(0, 7) : "",
        sections: parseCommitBody(body)
      });
    }

    // latest first (API is already newest-first; keep only range and stable-sort by version)
    entries.sort((a, b) => {
      if (versionGreater(a.version, b.version)) return -1;
      if (versionGreater(b.version, a.version)) return 1;
      return 0;
    });

    return entries;
  }

  async function openChangelog(fromVer, toVer, showAll = false) {
    try {
      // Creates a popup that shows the release notes
      // of each commit between two versions
      // with showAll set to true it will show
      // all commits msgs from the first numbered release

      const msg = (updateStatus.message || "");
      const oldState = updateStatus.state;
      setUpdateStatus("changelog",
        msg + "  (loading changelog…)",
        updateStatus.remoteVer);

      const entries = await fetchCommitsForChangelog(fromVer, toVer);

      function closeChangelogOverlay() {
        const el = document.getElementById("ntt-changelog-overlay");
        if (el) el.remove();
      }

      function formatChangelogDate(iso) {
        if (!iso) return "unknown date";
        try {
          return new Date(iso).toLocaleString(undefined, {
            year: "numeric",
            month: "short",
            day: "numeric",
            hour: "2-digit",
            minute: "2-digit"
          });
        } catch (_) {
          return iso;
        }
      }
      const HTML_NS = "http://www.w3.org/1999/xhtml";
      // Backdrop
      const overlay = document.createElementNS(HTML_NS, "div");
      overlay.id = "ntt-changelog-overlay";
      overlay.style.cssText = `
        position: fixed; inset: 0; z-index: 999999;
        background: rgba(0,0,0,0.45);
        display: flex; align-items: center; justify-content: center;
        padding: 24px;
        -moz-user-select: text;
        user-select: text;
      `;
      // Click anywhere outside of the popup to close it
      overlay.addEventListener("click", (aEvent) => {
        if (aEvent.target === overlay) closeChangelogOverlay();
      });

      // Outer panel (flex column)
      const panel = document.createElementNS(HTML_NS, "div");
      panel.style.cssText = `
        width: min(800px, 100%); max-height: 100%;
        display: flex; flex-direction: column;
        border-radius: 12px; overflow: hidden;
        background: light-dark(#f4f5f7, #1c1c1e);
        color: light-dark(#1a1a1a, #f2f2f7);
        box-shadow: 0 12px 40px rgba(0,0,0,0.35);
        font: 15px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif;
        -moz-user-select: text;
        user-select: text;
      `;

      // ---- Sticky header ----
      const header = document.createElementNS(HTML_NS, "div");
      header.style.cssText = `
        flex: 0 0 auto;
        display: flex; align-items: flex-start; gap: 12px;
        padding: 16px 18px 12px;
        background: light-dark(#f4f5f7, #1c1c1e);
        border-bottom: 1px solid light-dark(rgba(0,0,0,.08), rgba(255,255,255,.08));
      `;
      const fireTree = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAYAAACqaXHeAAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAAJcEhZcwAADsEAAA7BAbiRa+0AAApKSURBVHhe7ZsPkFVVHcfPfbsikLmrQ3/Ef0WRYlaIou0+KK1FLTVQTAfEIrP8Q1I5ZMYuiKyrDdMk2ZS5mULpmGlKMzI5Ew7JzP6RKXVKC7NIXd3SIQWFhNj3bp/vvecsj91337v37X27FH5nzp7f79z7zjm/3/mdc37nd89606dPN/sqGpc0vpvsTM/zTiC/umN5Ry54kCL2OQU0NDfUZzKZ841nLoBV50aTNuoRCsiTp4p9QgGNLY0e2YmM9OUIPgd6bPBgD5Yh/PWWThUZm48YEP79CL7Gy3iPIfwXKRoovPF9v9uSqWPEFIDgY7JLsksQ/AkE/wxFhX3pJTlz7/Pz/lOWTh0jogAEn4LgXQi+HPagsDTAk8Y3c/O5/GnQmhZCX6Yms93SqWPYFYDwcxFtA+RHwpIAPZj5BYz01I7WjnugJbxTQFUxbApA8Ex2abYVsX4G+7aw1OQY8dUIPrmztfO+zhs6+2z5sGH4LMAzWsWbSa7NNxB+HiM+H8FftWUB2Aa3kfkhV10MiwJwaOaRSXhn1s8j3skI/3PL7wWmwMs8f9OytblcbtDOkBaqrgCEn8Y2dztkofCnI/wmyw9CV1uXRv+5kDO1WMRRlk4dVVUAW904hF8NeWBYYl6wwv/F8qWw2eZozvuwJVNHVRWA8DeRTQg5sx3TnhtTePTk/96SQpPNU0fVFIDpH8fQXWxZSXQdK32H5coC5T1MFi6EnmliFyn0F1JDVRTAdkf/PTk5zvSfIK0MydiQBTwfkuZQ0qdDMl2UVQDz+AzSBywbC5j6RLKZISdrNtdi+olOchx+dpPdH3LAMwulWMulhpIKwOwOxmVdTVpF4wfY4rJg9L9AVhtyuLeeecTSyeCbn/DXxQAa4c+ydGooZwEXkt5FaqDxq4OSMkBRNWTnhlyA9koDGXar/HXIaTMwK1hbnBeZCiIVkG3B3DyzyLJqvhWLuMRy0fCNzF9J2Ml0eMDSkWg6t6nulAWnHGfZvcDvv0HmnKJJdOqblk4FkQpg4n6UrHDuH4AS2lHCpawJpSxnGsk972blf8XSkVj34LptPQ/2/NWye4Hfb0IJ37GsBmIxVjDLckNGpCDM47mW1CL2Y3ItYjVSAs9uoRNjgqeDMdXm+uV6S5VFb2/vfyw5GL6RP/FkyJga2l9F+8dafkgoqgBGWQuY23aeQQNX0IkroGWKmhoL6MQG3suSBtbhHB+9+bSlhgQOS2/KiYJ0cYE62l+LEg6xfMUoqgAam0Dn32PphzDDHAtSO0qQR+Z89JN4ZwPpUZRwEdNCe7XQ77fnc3m3jw8Z9OHPtH8VpNtOJ6CEu2nX7TYVIWoKfIjknvXH41BCJ2f3KXSkHVb7tN6ZhhLuYqvsQREboQ/XuwId/DhlMxuaGyazqNaRR7UXCwzGT2n7+5YVPkUbX7F0RSgaFca0FlNxG2Tez/nHdrZ1Phs+2QM0P4V3FiLwbNg4bmofnX+J9zciyDr4BxjVLeGj+KBvB9LuWshPhiVmK/WdRF1/s3wiRI3I+2y+kw7/09J7gXn5OBYxH4uYQAcuQTid+p4h/Tt4YTBqqeto8s8iwG2kZ7GOlShSfkZsIOgu2vsc5Mthiamnrpsr9RKLW0BL452Y9HyE6kXIfpOOA4Qalc/nD6NT4/l9H/WMYxFVHRNZPbMo4URofexweI33vko7CpXFBpYwhzbuhpTg6MQ/B+XIMhKhqAIQ4n6qnV2JAsqhsblxHEqZRf0LYCeHpUFs8NvkS2kv1pnBjrhOjKcHBSbYcpuSfj2KmgLOnFI/fLCebEHI2xUBRujLKNpBkn+hkNkez7MMEFRH5etIzs3+GPUVRppjIUoB/wr+eqaeETs4oFOGIsAoQlvr+bBSgtprxbQ1ReLiMdJvQjJQos4uiRClAC1mguaqvtBWDSjhYZSgoKlMdxTzegVTMJblWStQvNFhZtLFsKgCWFD+aEmPN7KWrhpQwhqUsMayp9K+/JBYYCrpqB1aEGcXfnuYpWMhygIeJwUnMFbu85RXG3TcRYwyWME5li4LptJWMhdh1m+Pt3QsFFUAlW5hRDoDxjOfYFtMdScoBhTQTZvuA4kuRCRBoaN2hM1jIcoCBLcvj0WrV1q6auhq69qNv/An0eTjg8LK8A6bx0KkAphb95L1BIxnFmIFVfs44cB0C+YyCh+KAsrGHwoRqQD2650MxTLLHoTzspItSuGuqoGRH2XJXTaPi8LAzUs2j4VSU0BWoNOXC2rMYoS+ZenUoe2L+o8JGN+8EOQxwO/eSeaCIywl/TtYLJRUAFbQx6h8CfIfJPpnlrFH6xpL6uDUOZH6A5+DNn8XFMaBH9wucR9P5b8UPbxFoaQChOCY6QcXl7Qtytu6FSV8nVT2t4mQCW6FhXX6/d5dSTD6o+nP1ywr6Iid6LN6LCFwVB6lUxdByu9WcPS75HewMKYSos62ZMew8LmI8yu0Fe9SlG8W8/eDIWNeh/+RpWOjrAIamhvqWPw0Ok4BITzzeRbGtYzC0C3BMwp9vzegEYKpFxVT6AcWeB6/kwJC+GYlAxXuWglQsvM0MjtTk3mR0bmXxhT5cav0Vhq8jQXnsqTHz4FAuSdQ97WWVYToByEZDfp1Nr9ZBel2pU2sGyssnQilR88PPlAWhqt7KbuU3eEotH05880dmioCwh+Ocu+BVIh9F3VfSb2R+ziCj8XiliP8r2DfHpaaVxmIOfTFnQcSoaQCOm7oeI5OyS9/PSwxh9LYdkw/0bW1GTNmDDqhIbw8TIXRtPUxgGYRwt8XPBwAbZG8fyaCd8EuIbl+v0Z/zkZ4980gMWJdlUXzutomk9MHUnW2hT83JV1xHRDmSIS/E1KBTdV3PfUvt8fbAKw9o3nneMrPINf6Myl80o9N/E6XrAovUiRGLAUIKOFiOqOvtU4JtzIVrmHBSmR61HMh9Sis7gItPdTTTlkeR6Oeio8mPwJezo0+fAy0HkWX7yC/BuF1m2xIiK0Agc6fRXcUiKwLS8zTdOaqfD7/W3uxKRJsdeP5bQvpy7CVuNS7aeuXmHwbp9XUrs4mUoCAEqYixF2Qzv+WNaynYzczkhu6buxy60UwdymbhAnP4zf6tFYfPomN7dSt2yVrqf8XCP73sDg9JFaAgAOkb3PfQyh9ryu8OLGDDmtL0nam4IQ+kx9JKhxx3RRbxDtP8fxU+B+GxcGlaHl1O1hkt+Vz+c0834zQb4SPq4OKFODAYnYynVwKqW+G7j5QFLSFyne4xUZxZCEKff1BNM925XK5Q7pv7HZ3AYYFQ1KAAxahVV3f7KcyssewiNWS++SaDgqvrWd0HwmO2AX4v1FApdgXFDB0P/5/HG8pwOb7Ld5SgM33W+z3Chj2bRBXej4epKLL+vCqC07uG4DOEi/aXFfrF3HadLdEq4bhtwDPLOSvzhH60FL4AUSnPrnNKtetUUWjq47hV4BvHuKvjtAKpUUlBVyK/j9R2hgRT7ChuWEMJq4PGkWRyWS2cF6oKMSVFCPqCo88jPkvtNGhw7cv9aUAAAAASUVORK5CYII=";

      const headerIcon = document.createElementNS(HTML_NS, "img");
      headerIcon.src = fireTree;
      headerIcon.style.cssText = "vertical-align: middle; height:44px;";
      header.appendChild(headerIcon);

      const headerText = document.createElementNS(HTML_NS, "div");
      headerText.style.cssText = "flex: 1 1 auto; min-width: 0;";

      const h1 = document.createElementNS(HTML_NS, "h1");
      h1.textContent = "Native Tree Tabs";
      h1.style.cssText = (showAll) ? "margin: 0 0 2px; font-size: 2rem;" : "margin: 0 0 2px; font-size: 1.35rem;";
      headerText.appendChild(h1);

      if (!showAll) {
        const sub = document.createElementNS(HTML_NS, "p");
        sub.textContent = `Changes from v${fromVer} → v${toVer}`;
        sub.style.cssText = "margin: 0; opacity: 0.7; font-size: 0.92rem;";
        headerText.appendChild(sub);
      }
      // close button
      const closeButton = document.createElementNS(HTML_NS, "button");
      closeButton.type = "button";
      closeButton.title = "Close";
      closeButton.setAttribute("aria-label", "Close");
      closeButton.style.cssText = `
        flex: 0 0 auto;
        width: 32px; height: 32px; padding: 0;
        border: none; border-radius: 8px;
        cursor: pointer; font: 22px/1 system-ui, sans-serif;
        background: light-dark(#e5e5ea, #3a3a3c);
        color: inherit;
        -moz-user-select: none;
        user-select: none;
      `;

      const closeImg = document.createElementNS(HTML_NS, "img");
      closeImg.src = "chrome://global/skin/icons/close.svg"
      closeImg.style.cssText = `
         -moz-context-properties: fill, fill-opacity, stroke;
       fill: var(--button-icon-fill);
       stroke: var(--button-icon-stroke);
      `;
      closeButton.appendChild(closeImg);
      closeButton.addEventListener("click", closeChangelogOverlay);

      header.appendChild(headerText);
      header.appendChild(closeButton);
      panel.appendChild(header);

      // ---- Scrollable body ----
      const body = document.createElementNS(HTML_NS, "div");
      body.style.cssText = `
        flex: 1 1 auto;
        overflow: auto;
        padding: 14px 18px 24px;
        -moz-user-select: text;
        user-select: text;
      `;

      if (!entries.length) {
        const empty = document.createElementNS(HTML_NS, "p");
        empty.textContent =
          `No versioned commits found between v${fromVer} and v${toVer}.`;
        empty.style.opacity = "0.7";
        body.appendChild(empty);
      }

      for (const entry of entries) {
        const card = document.createElementNS(HTML_NS, "section");
        card.style.cssText = `
          background: light-dark(#ffffff, #2c2c2e);
          border-radius: 14px; padding: 14px 16px; margin-bottom: 12px;
          box-shadow: 0 2px 10px rgba(0,0,0,0.08);
        `;

        const ver = document.createElementNS(HTML_NS, "div");
        ver.textContent = entry.version;
        ver.style.cssText =
          "font-weight: 700; color: light-dark(#1a612a, #80d1a3);";
        card.appendChild(ver);

        const meta = document.createElementNS(HTML_NS, "div");
        meta.textContent =
          "Released " + formatChangelogDate(entry.date) +
          (entry.sha ? " · " + entry.sha : "");
        meta.style.cssText =
          "font-size: 0.85rem; opacity: 0.65; margin-top: 2px;";
        card.appendChild(meta);

        const title = document.createElementNS(HTML_NS, "h2");
        title.textContent = entry.title;
        title.style.cssText = "font-size: 1rem; margin: 8px 0 10px;";
        card.appendChild(title);

        const addSection = (name, items) => {
          if (!items || !items.length) return;
          const h = document.createElementNS(HTML_NS, "h4");
          h.textContent = name;
          h.style.cssText =
            "margin: 8px 0 4px; font-size: 0.75rem; letter-spacing: 0.04em; " +
            "text-transform: uppercase; opacity: 0.65;";
          card.appendChild(h);
          const ul = document.createElementNS(HTML_NS, "ul");
          ul.style.margin = "0 0 0 1.2em";
          for (const item of items) {
            const li = document.createElementNS(HTML_NS, "li");
            li.textContent = item;
            ul.appendChild(li);
          }
          card.appendChild(ul);
        };

        const {
          Added,
          Changed,
          Fixed,
          other
        } = entry.sections;
        addSection("Added", Added);
        addSection("Changed", Changed);
        addSection("Fixed", Fixed);

        if (!Added.length && !Changed.length && !Fixed.length) {
          if (other.length) {
            addSection("Details", other);
          } else if (entry.body) {
            const pre = document.createElementNS(HTML_NS, "pre");
            pre.textContent = entry.body;
            pre.style.cssText =
              "white-space: pre-wrap; margin: 8px 0 0; font: inherit; opacity: 0.75;";
            card.appendChild(pre);
          }
        }
        body.appendChild(card);
      }

      panel.appendChild(body);
      overlay.appendChild(panel);
      document.documentElement.appendChild(overlay);

      // Close popup with escape key
      const onKey = (aEvent) => {
        if (aEvent.key === "Escape") {
          closeChangelogOverlay();
          window.removeEventListener("keydown", onKey, true);
        }
      };
      window.addEventListener("keydown", onKey, true);

      setUpdateStatus(oldState,
        msg,
        updateStatus.remoteVer);

    } catch (error) {
      console.error("Changelog failed:", error);
      setUpdateStatus("error", "Changelog failed: " + (error.message || error));
    }
  }

/************************************************************/
/*************         Settings segment         *************/
/************************************************************/

  let modifyCustomizePage = {
    //add an extra section, for the script options, in sidebar customize settings
    observersSet: new Map(),
    section: null,
    initialized: false,

    start: function() {
      if (this.initialized == false) {
        setTimeout(() => {
          //case where the sidebar settings are opened from the start
          if (SidebarController?._browser?.contentWindow?.location?.href == CUSTOMIZE_URL) {
            let doc = window.SidebarController._browser.contentDocument;
            if (doc.modifier == null) {
              doc.modifier = 1;
              this.load(doc);
            }
          }
        }, 1000);
        Services.obs.addObserver(this.observeDocs, "chrome-document-global-created", false);
        this.initialized = true;
      }
    },

    unload: function() {
      if (this.initialized == true) {
        Services.obs.removeObserver(this.observeDocs, "chrome-document-global-created", false);
        this.initialized = false;
      }
    },

    observeDocs: function(aSubject) {
      if (!(aSubject instanceof Ci.nsIDOMWindow)) return;
      const win = aSubject;
      const doc = win.document;
      if (doc.location.href !== CUSTOMIZE_URL) return;
      if (doc.readyState === "complete") {
        modifyCustomizePage.load(doc);
      } else {
        doc.addEventListener("DOMContentLoaded", modifyCustomizePage, {
          once: true
        });
      }
    },

    handleEvent: function(aEvent) {
      let document = aEvent.originalTarget;
      // let window = document.defaultView;
      if (document.modifier == null) {
        //make sure only one injector is loaded
        document.modifier = 1;
        this.load(document);
      }
    },

    updateElement: function(element, name) {
      let prefValue = getPref(name);
      if (element.tagName == "MOZ-CHECKBOX") {
        if (prefValue == true) {
          element.setAttribute("checked", "");
        } else {
          element.removeAttribute("checked");
        }
      } else if (element.tagName == "MOZ-SELECT" || element.tagName == "INPUT" || element.tagName == "OUTPUT") {
        element.value = prefValue;
      }
    },

    observeTopic: function(topic, element) {
      Services.prefs.addObserver(topic, this);
      this.observersSet.set(topic, element);
    },

    checkIfEnabled: function() {
      let enabled = getPref("treeTabs.enabled");
      if (enabled == false) {
        this.section?.setAttribute("section-disabled", "");
      } else if (enabled == true) {
        this.section?.removeAttribute("section-disabled");
      }
    },

    observe: function(subject, topic, name) {
      if (topic == "nsPref:changed") {
        if (name == "treeTabs.enabled") {
          this.checkIfEnabled();
        }
        if (name == "treeTabs.loading") {
          let state = this.observersSet.get(name);
          if (state != null) {
            let prefValue = getPref(name);
            if (prefValue == true) {
              state.disabled = true;
            } else {
              state.disabled = null;
            }
            this.checkIfEnabled();
            return;
          }
        }
        let elementOrArray = this.observersSet.get(name);
        if (elementOrArray != null) {
          if (Array.isArray(elementOrArray)) {
            for (let i = elementOrArray.length - 1; i >= 0; i--) {
              this.updateElement(elementOrArray[i], name);
            }
          } else {
            this.updateElement(elementOrArray, name);
          }
        }
      }
    },

    load: function(doc) {
      const nttVersion = getPref("treeTabs.version");
      let versionString = (nttVersion == null) ? "" : " (v" + nttVersion + ")";

      //find target
      let sidebarCustomize = doc.querySelector("sidebar-customize");
      if (sidebarCustomize == null || sidebarCustomize.shadowRoot == null) return;
      let shadowDomain = sidebarCustomize.shadowRoot;
      const scrollable = shadowDomain.querySelector(".sidebar-panel-scrollable-content");
      if (scrollable == null || shadowDomain.getElementById("tree-tabs-settings")) return;

      //Main element
      const extra = doc.createElement("moz-fieldset");
      extra.className = "customize-group";
      extra.id = "ntt-setting-section";
      extra.label = "Tree Tabs Settings"
      extra.supportPage = versionString;
      extra.href = "#";

      this.section = extra;
      scrollable.appendChild(extra);

      setTimeout(() => {
        //wait for the shadow  element to be build
        let link = extra.shadowRoot.querySelector("a");
        link.href = null;
        link.textContent = versionString;
        link.setAttribute("modified", "");
        link.addEventListener("click", async (aEvent) => {
          //opens release notes
          aEvent.preventDefault();
          let localVersion = await getLocalVersion();
          openChangelog("0", localVersion, true);
        });
      }, 1);

      this.checkIfEnabled();

      function createTitleDiv(name, sublabel = null, parent) {
        let hbox = doc.createXULElement("hbox");
        hbox.setAttribute("class", "ntt-input ntt-title");
        let labelElement = doc.createElement("label");
        labelElement.textContent = name;
        hbox.appendChild(labelElement);
        if (sublabel != null) {
          let subLabelElement = doc.createElement("label");
          subLabelElement.setAttribute("class", "sublabel");
          subLabelElement.textContent = sublabel;
          hbox.appendChild(subLabelElement);
        }
        parent.appendChild(hbox);
      }

      function createKeyInputBox(pref, label, parent) {
        let hbox = doc.createXULElement("hbox");
        hbox.setAttribute("class", "ntt-input");

        let labelElement = doc.createElement("label");
        labelElement.textContent = label;

        let div = doc.createElement("div");
        div.setAttribute("class", "input-container");

        let input = doc.createElement("input");
        input.setAttribute("type", "text");

        function formatShortcut(modifiers, key) {
          //shortcut object to string
          //output example => "Ctrl + A"
          //return only uppercase, and not shift modified symbols/numbers
          // keycode for "!"" and "1" is the same => returns "1" 
          // keycode for ">"" and "." is the same => returns "." 
          let parts = [];
          if (modifiers.ctrl) parts.push("Ctrl");
          if (modifiers.alt) parts.push("Alt");
          if (modifiers.shift) parts.push("Shift");
          if (modifiers.meta) parts.push("Meta");
          const codeToKey = new Map([[65, "A"], [66, "B"], [67, "C"], [68, "D"], [69, "E"], [70, "F"], [71, "G"], [72, "H"], [73, "I"], [74, "J"], [75, "K"], [76, "L"], [77, "M"], [78, "N"], [79, "O"], [80, "P"], [81, "Q"], [82, "R"], [83, "S"], [84, "T"], [85, "U"], [86, "V"], [87, "W"], [88, "X"], [89, "Y"], [90, "Z"], [48, "0"], [49, "1"], [50, "2"], [51, "3"], [52, "4"], [53, "5"], [54, "6"], [55, "7"], [56, "8"], [57, "9"], [190, "."], [188, ","], [59, ";"], [222, "'"], [219, "["], [221, "]"], [220, "\\"], [191, "/"], [192, "`"], [173, "-"], [61, "="], [13, "Enter"], [9, "Tab"], [8, "Backspace"], [46, "Delete"], [27, "Escape"], [32, "Space"], [38, "ArrowUp"], [40, "ArrowDown"], [37, "ArrowLeft"], [39, "ArrowRight"], [112, "F1"], [113, "F2"], [114, "F3"], [115, "F4"], [116, "F5"], [117, "F6"], [118, "F7"], [119, "F8"], [120, "F9"], [121, "F10"], [122, "F11"], [123, "F12"], [96, "0"], [97, "1"], [98, "2"], [99, "3"], [100, "4"], [101, "5"], [102, "6"], [103, "7"], [104, "8"], [105, "9"], [110, "."], [111, "/"], [106, "*"], [109, "-"], [107, "+"], [13, "Enter"]]);
          key = codeToKey.get(key);
          parts.push(key);
          return parts.join(" + ");
        }

        function setValue(input, value) {
          //replaces arrow strings with up/down/...
          value = value.replaceAll("ArrowUp", "Up").replaceAll("ArrowRight", "Right").replaceAll("ArrowLeft", "Left").replaceAll("ArrowDown", "Down");
          input.value = value;
          input.title = value;
          input.removeAttribute("unset");
        }

        function clearVal(aEvent) {
          setPref(pref, "");
          input.value = "Press new keys...";
          input.setAttribute("unset", "");
        }

        function resetVal(aEvent) {
          setPref(pref, "reset");
          setTimeout(() => {
            setValue(input, getPref(pref));
          }, 10);

        }

        const captureHandler = (aEvent) => {
          const mods = {
            ctrl: aEvent.ctrlKey,
            alt: aEvent.altKey,
            shift: aEvent.shiftKey,
            meta: aEvent.metaKey
          };
          if (aEvent.key == "Escape") {
            input.blur();
            return;
          }
          if (aEvent.key == "Backspace") {
            aEvent.preventDefault();
            aEvent.stopImmediatePropagation();
            return;
          } else if (aEvent.key.length > 1 && !(aEvent.key.startsWith("Arrow"))) {
            //only accept "normal" keys
            return;
          }
          document.removeEventListener("keydown", captureHandler, {
            capture: true
          });

          aEvent.preventDefault();
          aEvent.stopImmediatePropagation();
          const shortcutStr = formatShortcut(mods, aEvent.keyCode);

          // Save to pref
          setPref(pref, shortcutStr)
          //Update input box
          setValue(input, shortcutStr);
          document.removeEventListener("keydown", captureHandler, {
            capture: true
          });
          input.blur();
        };

        input.addEventListener("click", () => {
          input.value = "Press new keys...";
          input.setAttribute("focused", "true");

          document.addEventListener("keydown", captureHandler, {
            capture: true
          });
        });

        input.addEventListener("blur", (aEvent) => {
          document.removeEventListener("keydown", captureHandler, {
            capture: true
          });
          setValue(input, getPref(pref));
        });

        let b3 = doc.createElement("button");
        b3.setAttribute("class", "extra-button restore-button");
        b3.addEventListener("click", (aEvent) => resetVal(aEvent));
        b3.title = "Restore to Default";
        b3.setAttribute("label", "Restore to Default");

        let b4 = doc.createElement("button");
        b4.setAttribute("class", "extra-button delete-button");
        b4.addEventListener("click", (aEvent) => clearVal(aEvent));
        b4.title = "Clear shortcut";
        b4.setAttribute("label", "Clear shortcut");

        if (pref != null) {
          let prefValue = getPref(pref);
          if (prefValue != null && prefValue != "") {
            setValue(input, prefValue)
          } else {
            input.value = "Press new keys...";
            input.setAttribute("unset", "");
          }
        }
        hbox.appendChild(labelElement);
        div.appendChild(input);
        hbox.appendChild(div);
        hbox.appendChild(b3);
        hbox.appendChild(b4);
        parent.appendChild(hbox);
        return hbox;
      }

      function createSliderInput(pref, options, label, parent) {
        let hbox = doc.createXULElement("hbox");
        hbox.setAttribute("class", "ntt-input");

        let labelElement = doc.createElement("label");
        labelElement.textContent = label;

        let div = doc.createElement("div");
        div.setAttribute("class", "input-container");

        let input = doc.createElement("input");
        input.setAttribute("class", "ntt-slider");

        input.setAttribute("type", "range");
        input.setAttribute("min", options.min);
        input.setAttribute("step", options.step);
        input.setAttribute("max", options.max);

        let output = doc.createElement("output");

        function checkAndSetPref() {
          //max decimals 2 ,rounds up
          // removes unwanted zeros  2.00  => 2
          let value = (+parseFloat(input.value).toFixed(1)).toString();

          if (isNaN(value) || value < options.min || value > options.max) {
            //check limits
            input.value = getPref(pref);
            output.value = input.value;
          } else {
            input.value = value;
            output.value = value;
            setPref(pref, value);
          }
        }

        // Run with a small delay to avoid
        // unnecessary reloading the style
        input.addEventListener("input", (aEvent) => {
          runWithDelay(input, 50, 100, checkAndSetPref);
        });

        function resetVal(aEvent) {
          clearUserPref(pref);
          input.value = getPref(pref);
          output.value = input.value;
        }

        modifyCustomizePage.observeTopic(pref, [input, output]);

        let b3 = doc.createElement("button");
        b3.setAttribute("class", "extra-button restore-button");
        b3.addEventListener("click", (aEvent) => resetVal(aEvent));
        b3.title = "Restore to Default";
        b3.setAttribute("label", "Restore to Default");

        if (pref != null) {
          let prefValue = getPref(pref);
          if (prefValue != null) {
            input.setAttribute("value", prefValue);
            output.value = input.value;
          }
        }

        hbox.appendChild(labelElement);
        div.appendChild(input);
        div.appendChild(output);
        div.appendChild(b3);
        hbox.appendChild(div);
        parent.appendChild(hbox);
        return hbox;
      }

      function createNumberInputBox(pref, options, label, parent) {
        let hbox = doc.createXULElement("hbox");
        hbox.setAttribute("class", "ntt-input");

        let labelElement = doc.createElement("label");
        labelElement.textContent = label;

        let div = doc.createElement("div");
        div.setAttribute("class", "input-container");

        let input = doc.createElement("input");
        input.setAttribute("type", "number");
        input.setAttribute("min", options.min);
        input.setAttribute("step", options.step);
        input.setAttribute("max", options.max);

        function checkAndSetPref() {
          //max decimals 2 ,rounds up
          // removes unwanted zeros  2.00  => 2
          let value = (+parseFloat(input.value).toFixed(1)).toString();

          if (isNaN(value) || value < options.min || value > options.max) {
            //check limits
            input.value = getPref(pref);
          } else {
            input.value = value;
            setPref(pref, value);
          }
        }

        function changeVal(aEvent, dir) {
          if (dir == 1)
            input.stepUp();
          else
            input.stepDown();
          let check = checkAndSetPref();
        }

        function resetVal(aEvent) {
          clearUserPref(pref);
          input.value = getPref(pref);
        }

        input.addEventListener("keydown", (aEvent) => {
          if (aEvent.key === "Enter") {
            checkAndSetPref();
            input.blur();
          } else if (aEvent.key === "Escape") {
            input.blur();
          }
        });
        input.addEventListener("blur", (aEvent) => {
          input.value = getPref(pref)
        });

        modifyCustomizePage.observeTopic(pref, input);

        let b1 = doc.createElement("button");
        b1.addEventListener("click", (aEvent) => changeVal(aEvent, -1));
        b1.innerHTML = "-";
        b1.setAttribute("label", "Increase");

        let b2 = doc.createElement("button");
        b2.innerHTML = "+";
        b2.addEventListener("click", (aEvent) => changeVal(aEvent, 1));
        b2.setAttribute("label", "Decrease");

        let b3 = doc.createElement("button");
        b3.setAttribute("class", "extra-button restore-button");
        b3.addEventListener("click", (aEvent) => resetVal(aEvent));
        b3.title = "Restore to Default";
        b3.setAttribute("label", "Restore to Default");

        if (pref != null) {
          let prefValue = getPref(pref);
          if (prefValue != null) {
            input.setAttribute("value", prefValue);
          }
        }
        hbox.appendChild(labelElement);
        div.appendChild(b1);
        div.appendChild(input);
        div.appendChild(b2);
        hbox.appendChild(div);
        hbox.appendChild(b3);
        parent.appendChild(hbox);
        return hbox;
      }

      function createMenuListBox(pref, label, options, parent, nest = null) {

        if (pref != null) {
          let prefValue = getPref(pref);
          // modifyCustomizePage.observeTopic(pref, selectBox);
        } else {
          return;
        }

        let hbox = doc.createXULElement("hbox");
        hbox.setAttribute("class", "ntt-input ntt-list");
        hbox.setAttribute("pressed", "");

        let labelElement = doc.createElement("label");
        labelElement.textContent = label;
        hbox.appendChild(labelElement);

        let collapseContainer = doc.createElement("div");
        collapseContainer.setAttribute('class', 'collapse-container');

        let collapseButton = doc.createElement("button");
        collapseButton.setAttribute('class', 'extra-button collapse-button');
        collapseContainer.appendChild(collapseButton);
        collapseContainer.addEventListener("click", (aEvent) => togglePress(aEvent));

        let mainDiv = doc.createElement("div");
        let itemsMenu = doc.createElement('menulist');
        let itemsMenuHider = doc.createElement('menulist');
        itemsMenuHider.setAttribute('class', 'menulist-hider');
        itemsMenuHider.addEventListener("click", (aEvent) => togglePress(aEvent));

        mainDiv.appendChild(itemsMenu);
        mainDiv.appendChild(itemsMenuHider);
        hbox.appendChild(mainDiv);
        hbox.appendChild(collapseContainer);

        function togglePress(aEvent) {
          if (!hbox.hasAttribute("pressed"))
            hbox.setAttribute("pressed", "");
          else
            hbox.removeAttribute("pressed", "");
        }

        function updatePref() {
          let valString = "";
          itemsMenu.childNodes.forEach((item, index) => {
            if (index > 0) {
              valString = valString + ",";
            }
            valString = valString + item.getAttribute("value").toString();
          });
          setPref(pref, valString);
        }

        function moveItem(aEvent, dir) {
          let item = getClosest(aEvent.target, ".ntt-list-item");
          if (item) {
            let sibling;
            if (dir == 1) {
              sibling = item.nextSibling;
              if (sibling)
                sibling.after(item);
            } else {
              sibling = item.previousSibling;
              if (sibling)
                itemsMenu.insertBefore(item, sibling);
            }
            updatePref();
          }
        }

        function populateItemMenu() {
          let val = getPref(pref);
          if (val == null) {
            return;
          }
          let order = val.split(",");
          while (itemsMenu.childNodes.length > 0) {
            itemsMenu.removeChild(itemsMenu.lastChild);
          }
          for (let i = 0; i < order.length; i++) {
            let index = parseInt(order[i], 10);
            let item = options.find(option => option.value == index);
            if (item) {
              let emptyOption = doc.createElement("div");
              emptyOption.setAttribute('class', 'ContentSelectDropdown-item-0 ntt-list-item');
              emptyOption.setAttribute("value", item.value);
              emptyOption.setAttribute("label", item.label);
              emptyOption.setAttribute("image", "chrome://global/skin/icons/move-16.svg");
              emptyOption.setAttribute("draggable", "true");

              let optionImg = doc.createElement("img");
              optionImg.setAttribute("src", "chrome://global/skin/icons/move-16.svg");

              let emptyOptionlabel = doc.createElement("label");
              emptyOptionlabel.textContent = item.label;

              let buttonContainer = doc.createElement("div");
              buttonContainer.setAttribute('class', 'input-container');
              let b1 = doc.createElement("button");
              b1.addEventListener("click", (aEvent) => moveItem(aEvent, -1));
              b1.setAttribute('class', 'extra-button moveup-button');
              let b2 = doc.createElement("button");
              b2.addEventListener("click", (aEvent) => moveItem(aEvent, 1));
              b2.setAttribute('class', 'extra-button movedown-button');

              emptyOption.appendChild(optionImg);
              emptyOption.appendChild(emptyOptionlabel);
              buttonContainer.appendChild(b1);
              buttonContainer.appendChild(b2);
              emptyOption.appendChild(buttonContainer);
              itemsMenu.appendChild(emptyOption);
            }
          }
        }
        populateItemMenu();

        let isDragging = false;
        let draggedItem = null;
        let previousNextitem = null;
        let helddown = 0;
        let dragStartPos, containerOffsetY, clientTop;

        itemsMenu.addEventListener("mousedown", (aEvent) => {
          let button = aEvent.button;
          if (button != 0) {
            return;
          }
          aEvent.preventDefault();
          let targetButton = getClosest(aEvent.target, ".ntt-list-item button");
          if (targetButton) {
            return;
          }
          let item = getClosest(aEvent.target, ".ntt-list-item");
          if (item) {
            helddown = 0;
            isDragging = true;
            draggedItem = item;
            dragStartPos = Array.prototype.indexOf.call(item.parentNode.children, item) - 1;
            containerOffsetY = draggedItem.offsetTop;
            clientTop = aEvent.clientY;
            draggedItem.classList.add("dragging");
            draggedItem.style.top = containerOffsetY + "px";
            draggedItem.style.position = "absolute";
            draggedItem.style.backgroundColor = "-moz-menuhover";
            doc.addEventListener("mousemove", handleMouseMove);
            doc.addEventListener("mouseup", handleMouseUp, true);

            let nextItem = draggedItem.nextSibling;
            if (nextItem) {
              nextItem.style.marginTop = "25px";
              previousNextitem = nextItem;
            }
          }
        });

        let handleMouseMove = function(aEvent) {
          if (isDragging && draggedItem) {
            helddown++;
            draggedItem.style.top = (containerOffsetY - (clientTop - aEvent.clientY)) + "px";
            let itemSiblings = Array.from(itemsMenu.querySelectorAll(".ntt-list-item:not(.dragging)"));
            let nextItem = itemSiblings.find((sibling) => {
              return (
                aEvent.clientY - itemsMenu.getBoundingClientRect().top <=
                sibling.offsetTop + sibling.offsetHeight / 2
              );
            });
            if (previousNextitem) {
              previousNextitem.style.marginTop = "";
            }
            if (nextItem) {
              nextItem.style.marginTop = "25px";
              previousNextitem = nextItem;
            }
            itemsMenu.insertBefore(draggedItem, nextItem);
          } else {
            doc.removeEventListener("mousemove", handleMouseMove);
          }
        }

        let dragEnds = function(clickOnly = false) {
          if (draggedItem) {
            if (previousNextitem)
              previousNextitem.style.marginTop = "";
            draggedItem.style.top = "";
            draggedItem.style.position = "";
            draggedItem.style.background = "";
            draggedItem.classList.remove("dragging");
            isDragging = false;

            let dragEndPos = Array.prototype.indexOf.call(draggedItem.parentNode.children, draggedItem) - 1;
            if (clickOnly) {
              return;
            }

            if (dragStartPos != dragEndPos) {
              let nextItem;
              let itemSiblings = itemsMenu.querySelectorAll("menuitem:not(.dragging)");
              itemSiblings.forEach((sibling) => {
                sibling.style.marginTop = "";
                if (sibling.previousSibling === draggedItem)
                  nextItem = sibling;
              });
              updatePref();
            }
            draggedItem = null;
          }
        }

        let handleMouseUp = function(aEvent) {
          if (draggedItem) {
            if (helddown > 10) {
              aEvent.preventDefault();
              dragEnds();
            } else {
              let clickOnly;
              dragEnds(clickOnly = true);
            }
          }
          doc.removeEventListener("mouseup", handleMouseUp);
        }

        if (nest != null) {
          hbox.slot = "nested";
          nest.appendChild(hbox);
        } else {
          parent.appendChild(hbox);
        }
        return hbox;
      }

      function createSelectBox(pref, label, options, type, parent, nest = null) {
        let hbox = doc.createXULElement("hbox");
        hbox.setAttribute("class", "ntt-input");

        let labelElement = doc.createElement("label");
        labelElement.textContent = label;

        let selectBox = doc.createElement("select");
        selectBox.setAttribute("class", "ntt-select");
        selectBox.setAttribute("label", label);

        for (let i = 0; i < options.length; i++) {
          let emptyOption = doc.createElement("option");
          emptyOption.setAttribute("value", options[i].value);
          emptyOption.setAttribute("label", options[i].label);
          selectBox.appendChild(emptyOption);
        }
        if (pref != null) {
          let prefValue = getPref(pref);
          selectBox.value = prefValue;

          selectBox.addEventListener("change", (aEvent) => {
            let value = selectBox.value;
            if (type == "boolean") {
              if (value == "true")
                value = true;
              else
                value = false;
            } else if (type == "number") {
              value = parseInt(value, 10);
            }
            setPref(pref, value);
          });
          modifyCustomizePage.observeTopic(pref, selectBox);

        }
        hbox.appendChild(labelElement);
        hbox.appendChild(selectBox);

        if (nest != null) {
          hbox.slot = "nested";
          nest.appendChild(hbox);
        } else {
          parent.appendChild(hbox);
        }
        return hbox;
      }

      function createCheckBox(pref, label, parent, nest = null) {
        let checkBox = doc.createElement("moz-checkbox");
        checkBox.setAttribute("type", "checkbox");
        checkBox.setAttribute("class", "ntt-checkbox");
        checkBox.setAttribute("label", label);
        checkBox.setAttribute("inputlayout", "inline");

        if (pref != null) {
          let prefValue = getPref(pref);
          if (prefValue == true) {
            checkBox.setAttribute("checked", "");
          }
          checkBox.addEventListener("change", (aEvent) => {
            if (aEvent.target.checked) {
              setPref(pref, true);
            } else {
              setPref(pref, false);
            }
            aEvent.preventDefault();
            aEvent.stopPropagation();
          });
          modifyCustomizePage.observeTopic(pref, checkBox);
        }
        if (nest != null) {
          checkBox.slot = "nested";
          nest.appendChild(checkBox);
        } else {
          parent.appendChild(checkBox);
        }
        return checkBox;
      }

      function addExtraSection(name) {
        let section = document.createElement("div");
        section.className = "extra-rules-section";

        let header = document.createElement("div");
        header.className = "extra-rules-header";
        header.textContent = name;
        header.addEventListener("click", () => {
          section.classList.toggle("expanded");
        });

        section.appendChild(header);
        return section;
      }

      /*  Domain Color Rules Functions  */
      function addDomainColorRulesSettings(container) {
        let section = addExtraSection("Per Domain Tab Color");

        let content = document.createElement("div");
        content.className = "domain-rules-content";

        let listContainer = document.createElement("div");
        listContainer.id = "domain-rules-list";

        let addBtn = document.createElement("button");
        addBtn.className = "domain-rules-add-btn";
        addBtn.textContent = "Add Rule";
        addBtn.addEventListener("click", () => {
          addDomainRuleRow(listContainer);
        });

        content.appendChild(listContainer);
        content.appendChild(addBtn);
        createSliderInput("treeTabs.style.customColorIntensity", {
          min: 1,
          step: 1,
          max: 100
        }, "Color Intensity:", section);

        createCheckBox("treeTabs.style.colorPerUsercontextId", "Container coloring", section);
        createCheckBox("treeTabs.style.colorAutoPerDomain", "Auto-color (when no rule exists)", section);

        section.appendChild(content);
        container.appendChild(section);

        loadDomainRulesToUI(listContainer);
      }

      function addDomainRuleRow(listContainer, rule = null) {

        let row = document.createElement("div");
        row.className = "domain-rule-item";

        let domainDiv = document.createElement("div");
        domainDiv.className = "domain-wrapper";

        let select = document.createElement("select");
        select.className = "domain-operator ntt-select";
        let opt1 = document.createElement("option");
        opt1.value = "startswith";
        opt1.textContent = "Starts with:";
        let opt2 = document.createElement("option");
        opt2.value = "endswith";
        opt2.textContent = "Ends with:";
        select.appendChild(opt1);
        select.appendChild(opt2);
        if (rule) select.value = rule.operator || "startswith";

        let domainInput = document.createElement("input");
        domainInput.type = "text";
        domainInput.className = "domain-input";
        domainInput.placeholder = "example.com";
        domainInput.value = rule ? rule.domain : "";

        domainDiv.appendChild(select);
        domainDiv.appendChild(domainInput);

        // Background Wrapper (Checkbox + Color Input)
        let backgroundWrapper = document.createElement("div");
        backgroundWrapper.textContent = "Background:";
        backgroundWrapper.className = "check-color-wrapper";

        let enableBgCheck = document.createElement("input");
        enableBgCheck.type = "checkbox";
        enableBgCheck.className = "enable-background";
        enableBgCheck.title = "Enable Background Color";
        // Default true
        enableBgCheck.checked = (rule != null) ? (!rule.bgColorDisabled) ? false : rule.bgColor : true;

        let bgColorInput = document.createElement("input");
        bgColorInput.type = "color";
        bgColorInput.className = "bg-color";
        bgColorInput.value = rule ? rule.bgColor : "#0a84ff";
        bgColorInput.title = "Background Color";

        enableBgCheck.addEventListener("change", () => {
          bgColorInput.disabled = !enableBgCheck.checked;
          saveDomainRulesFromUI(listContainer);
        });

        backgroundWrapper.appendChild(enableBgCheck);
        backgroundWrapper.appendChild(bgColorInput);

        // Border Wrapper (Checkbox + Color Input)
        let borderWrapper = document.createElement("div");
        borderWrapper.className = "check-color-wrapper";
        borderWrapper.textContent = "Outline:";

        let enableBorderCheck = document.createElement("input");
        enableBorderCheck.type = "checkbox";
        enableBorderCheck.className = "enable-border";
        enableBorderCheck.title = "Enable Outline Color";
        // Default to false/unchecked
        enableBorderCheck.checked = (rule != null) ? (!rule.borderColorDisabled) ? false : rule.borderColor : false;

        let borderColorInput = document.createElement("input");
        borderColorInput.type = "color";
        borderColorInput.className = "border-color";
        borderColorInput.value = (rule && rule.borderColor) ? rule.borderColor : "#bf9f1e";
        borderColorInput.disabled = !enableBorderCheck.checked; // Disabled by default
        borderColorInput.title = "Outline Color";

        enableBorderCheck.addEventListener("change", () => {
          borderColorInput.disabled = !enableBorderCheck.checked;
          saveDomainRulesFromUI(listContainer);
        });

        borderWrapper.appendChild(enableBorderCheck);
        borderWrapper.appendChild(borderColorInput);

        let removeBtn = document.createElement("button");
        removeBtn.className = "remove-rule-btn";
        removeBtn.textContent = "Remove";
        removeBtn.addEventListener("click", () => {
          row.remove();
          saveDomainRulesFromUI(listContainer);
        });

        function moveItem(aEvent, dir) {
          let item = getClosest(aEvent.target, ".domain-rule-item");
          if (item) {
            let sibling;
            if (dir == 1) {
              sibling = item.nextSibling;
              if (sibling)
                sibling.after(item);
            } else {
              sibling = item.previousSibling;
              if (sibling)
                listContainer.insertBefore(item, sibling);
            }
            saveDomainRulesFromUI(listContainer);
          }
        }

        let buttonOrderWrapper = document.createElement("div");
        buttonOrderWrapper.className = "domain-button-row";

        let b1 = doc.createElement("button");
        b1.addEventListener("click", (aEvent) => moveItem(aEvent, -1));
        b1.setAttribute('class', 'extra-button moveup-button');
        let b2 = doc.createElement("button");
        b2.addEventListener("click", (aEvent) => moveItem(aEvent, 1));
        b2.setAttribute('class', 'extra-button movedown-button');

        // Save and reload stylesheet on any change
        // Avoid running for any small change
        // and run when the change is finalized
        // performance friendly :D
        [select, domainInput, bgColorInput, borderColorInput].forEach(el => {
          el.addEventListener("change", () => runWithDelay(el, 200, 400, saveDomainRulesFromUI, listContainer));
          el.addEventListener("input", () => runWithDelay(el, 200, 400, saveDomainRulesFromUI, listContainer));
        });

        buttonOrderWrapper.appendChild(b1);
        buttonOrderWrapper.appendChild(removeBtn);
        buttonOrderWrapper.appendChild(b2);
        row.appendChild(domainDiv);
        row.appendChild(backgroundWrapper);
        row.appendChild(borderWrapper);
        row.appendChild(buttonOrderWrapper);
        listContainer.appendChild(row);
      }

      function saveDomainRulesFromUI(listContainer) {
        let rules = [];
        let rows = listContainer.querySelectorAll(".domain-rule-item");

        rows.forEach(row => {
          let select = row.querySelector(".domain-operator");
          let domain = row.querySelector(".domain-input").value.trim();
          if (!domain) return;

          let enableBgCheck = row.querySelector(".enable-background");
          let bgColorInput = row.querySelector(".bg-color");

          let enableBorderCheck = row.querySelector(".enable-border");
          let borderColorInput = row.querySelector(".border-color");

          let ruleObj = {
            operator: select.value,
            domain: domain,
            bgColor: bgColorInput.value,
            borderColor: borderColorInput.value,
            bgColorDisabled: enableBgCheck.checked,
            borderColorDisabled: enableBorderCheck.checked,
          };

          rules.push(ruleObj);
        });

        setPref("treeTabs.style.domainColorRules", JSON.stringify(rules));
        // No need to reload stylesheet immediately
        // will run on pref observer
        // updateDomainColorRulesStyle(); 
      }

      function loadDomainRulesToUI(listContainer) {
        listContainer.innerHTML = "";
        let rulesStr = getPref("treeTabs.style.domainColorRules", "[]");
        let rules = [];
        try {
          rules = JSON.parse(rulesStr);
        } catch (error) {
          console.error(error);
          return;
        }

        if (rules == null || rules.length === 0) {
          // Add one empty row by default
          addDomainRuleRow(listContainer);
        } else {
          rules.forEach(rule => addDomainRuleRow(listContainer, rule));
        }
      }

      let stateCheckBox = createCheckBox("treeTabs.enabled", "Enabled", extra);
      modifyCustomizePage.observeTopic("treeTabs.loading", stateCheckBox);

      createCheckBox("treeTabs.behavior.lockCtrlTabInPanel", "Lock tab switching in Panel", extra);
      createCheckBox("treeTabs.behavior.hopOverCollapsedTabs", "Hop over collapsed tabs", extra);
      let n2 = createCheckBox("treeTabs.behavior.hopOverUnloadedTabs", "Hop over unloaded tabs", extra);
      createCheckBox("treeTabs.behavior.hopOverCollapsedTabsInlcudeRestored", "Include session restored tabs", extra, n2);
      createCheckBox("treeTabs.behavior.noSwitchOnTabDrag", "Drag tabs without activating them", extra);
      let n1 = createCheckBox("treeTabs.behavior.switchSelectedOnClick", "Click active tab to switch to the last active tab", extra);
      createCheckBox("treeTabs.behavior.switchSelectedOnClickStayOnPanel", "Stay in Panel", extra, n1);
      createCheckBox("treeTabs.behavior.changePanelOnScroll", "Scroll Panel header to cycle between Panels", extra);
      createCheckBox("treeTabs.behavior.collapseTreesAutomatically", "Automatically Collapse Trees", extra);
      createCheckBox("treeTabs.behavior.collapseGroupsAutomatically", "Automatically Collapse Tab Groups", extra);
      let n3 = createCheckBox("treeTabs.behavior.smartResizeSidebar", "Smart expand/collapse sidebar on window size mode change", extra);
      createCheckBox("treeTabs.behavior.smartResizeSidebarNormalModeAutoExpand", "Auto expand on normal mode", extra, n3);
      createCheckBox("treeTabs.style.bookmarksToolbarReposition", "Bookmarks Toolbar adjust", extra);
      createSelectBox("treeTabs.behavior.openNewTabsLocation", "New tabs open at:", [{
        label: "Bottom",
        value: 0
      }, {
        label: "Top",
        value: 1
      }, {
        label: "Top, under Groups",
        value: 2
      }], "number", extra);
      createSelectBox("browser.tabs.insertRelatedAfterCurrent", "Open new related tabs as:", [{
        label: "First child",
        value: true
    }, {
        label: "Last child",
        value: false
    }], "boolean", extra);
      createSelectBox("treeTabs.behavior.goBackBehavior", "Back button, with no history:", [{
        label: "Do nothing",
        value: 0
      }, {
        label: "Close tab",
        value: 1
      }, {
        label: "Close and select last active",
        value: 2
      }], "number", extra);
      createSelectBox("treeTabs.behavior.globalTabsClose", "Global Pins allow close:", [{
          label: "Never",
          value: 0
      }, {
          label: "Middle Click",
          value: 1
      }, {
          label: "Context Menu",
          value: 2
      }, {
          label: "Both",
          value: 3
      }
      ], "number", extra);
      createMenuListBox("treeTabs.behavior.switchOnClose", "When active tab closes, switch to (priority):", [{
          label: "First child",
          value: 0
    }, {
          label: "Previous sibling",
          value: 1
    }, {
          label: "Next sibling",
          value: 2
    }, {
          label: "Parent tab",
          value: 3
    }, {
          label: "Previous tab",
          value: 4
    }, {
          label: "Next tab",
          value: 5
    }, {
          label: "Last active tab",
          value: 6
    }, {
          label: "Last active tab (stay on Panel)",
          value: 7
    }, {
          label: "Previous tree root",
          value: 8
    }, {
          label: "Next tree root",
          value: 9
        },
    ], extra);

      // createSelectBox("treeTabs.behavior.insertTabs", "Open tabs as",["First child","Last Child","Sibling",""] extra);
      createTitleDiv("Style options", null, extra);
      createNumberInputBox("treeTabs.tabHeight", {
        min: 13,
        step: 1,
        max: 99
      }, "Tab height:", extra);
      createNumberInputBox("treeTabs.tabBorderRadius", {
        min: 0,
        step: 1,
        max: 99
      }, "Tab border radius:", extra);
      createNumberInputBox("treeTabs.labelFontSize", {
        min: 0,
        step: 0.1,
        max: 99
      }, "Tab font size:", extra);
      createNumberInputBox("treeTabs.rootTabTopMargin", {
        min: 0,
        step: 1,
        max: 99
      }, "Gap between trees:", extra);
      createNumberInputBox("treeTabs.branchTabTopMargin", {
        min: 0,
        step: 1,
        max: 99
      }, "Tree children gap:", extra);
      createNumberInputBox("treeTabs.style.tabLeftRightPadding", {
        min: 0,
        step: 0.5,
        max: 99
      }, "Tab sides padding:", extra);
      createNumberInputBox("treeTabs.style.tabIconStart", {
        min: 0,
        step: 0.5,
        max: 99
      }, "Tab Icon start:", extra);
      createNumberInputBox("treeTabs.style.pinnedTabWidth", {
        min: 1,
        step: 1,
        max: 99
      }, "Pinned tabs min width:", extra);
      createNumberInputBox("treeTabs.style.childCounterSize", {
        min: 10.5,
        step: 0.1,
        max: 16
      }, "Child counter size:", extra);
      createSliderInput("treeTabs.style.treeIndentation", {
        min: 0,
        step: 1,
        max: 100
      }, "Tree Indentation:", extra);
      createCheckBox("treeTabs.style.customText", "Tab text styling", extra);
      let customTabBackground = createCheckBox("treeTabs.style.customBackground", "Tab background styling", extra);
      createCheckBox("treeTabs.style.fadeSessionRestoredTabs", "Fade session restored tabs", extra);
      createCheckBox("treeTabs.style.customSelectedTabStyle", "Style selected tab", extra, customTabBackground);
      createCheckBox("treeTabs.style.panelHeaderTabCounter", "Active Panel tab counter", extra);
      createCheckBox("treeTabs.style.groupTabCounter", "Group tab counter", extra);
      createCheckBox("treeTabs.style.addColorTabContext", "Context menu option to change tab color", extra);
      createSelectBox("treeTabs.style.customGroups", "Tab Groups style", [{
        label: "Default",
        value: 0
    }, {
        label: "Hybrid",
        value: 1
    }, {
        label: "Tab-like",
        value: 2
    }, {
        label: "Middle",
        value: 3
    }, {
        label: "Square",
        value: 4
    }, {
        label: "Proton",
        value: 5
    }], "number", extra);
      createSelectBox("treeTabs.style.twistyStyle", "Collapsed tree counter style", [{
        label: "Left",
        value: 0
    }, {
        label: "Left alt",
        value: 3
    }, {
        label: "Right",
        value: 1
    }, {
        label: "Right alt",
        value: 2
    }], "number", extra);
      createSelectBox("treeTabs.style.contextLineStyle", "Container indicator style", [{
        label: "Default",
        value: 0
    }, {
        label: "Hide",
        value: 1
    }, {
        label: "Left line",
        value: 2
    }, {
        label: "Right line",
        value: 3
    }, {
        label: "Favicon outline",
        value: 4
    }, {
        label: "Outline",
        value: 5
    }, {
        label: "Left border",
        value: 6
    }, {
        label: "Right border",
        value: 7
    }, {
        label: "Inline border",
        value: 8
    }], "number", extra);


      addDomainColorRulesSettings(extra);

      // ---------- Keyboard shortcuts----------

      createTitleDiv("Keyboard Shortcuts", "(click to change)", extra);
      createKeyInputBox("treeTabs.shortcuts.createPanel", "Create new Tab Panel:", extra);
      createKeyInputBox("treeTabs.shortcuts.cycleTabPanels", "Select next Panel:", extra);
      createKeyInputBox("treeTabs.shortcuts.cycleTabPanelsReverse", "Select previous Panel:", extra);
      createKeyInputBox("treeTabs.shortcuts.moveTabUp", "Move tab up:", extra);
      createKeyInputBox("treeTabs.shortcuts.moveTabDown", "Move tab down:", extra);
      createKeyInputBox("treeTabs.shortcuts.indentTabOut", "Indent tab:", extra);
      createKeyInputBox("treeTabs.shortcuts.indentTab", "Outdent tab:", extra);
      createKeyInputBox("treeTabs.shortcuts.flipActive", "Switch to last active tab:", extra);
      createKeyInputBox("treeTabs.shortcuts.toggleAlwaysOnTab", "Toggle Always On Tab", extra);

      // ---------- Update section----------
      createTitleDiv("Tree Tab Updates", null, extra);

      // Auto-update checkbox
      // Checkbox – only writes the pref; ntt observer does the rest
      createCheckBox("treeTabs.update.autoUpdate", "Enable automatic updates", extra);

      // Action button
      let updateButton = doc.createElement("button");
      updateButton.className = "ntt-update-button";
      updateButton.setAttribute.innerText = "Check for new version";
      extra.appendChild(updateButton);

      // Status label
      let statusLabel = doc.createElement("label");
      statusLabel.className = "ntt-update-status";
      statusLabel.textContent = updateStatus.message || "Ready";
      extra.appendChild(statusLabel);

      // keep references so setUpdateStatus can update them live
      updateUIElements.label = statusLabel;
      updateUIElements.button = updateButton;
      setUpdateStatus(updateStatus.state, updateStatus.message, updateStatus.remoteVer);

      // Button click
      updateButton.addEventListener("click", async () => {
        if (updateStatus.state === "updated") {
          // Restart browser
          Services.startup.quit(Services.startup.eAttemptQuit | Services.startup.eRestart);
          return;
        }
        if (updateStatus.state === "available" && getPref("treeTabs.update.autoUpdate") === false) {
          // install the pending update
          await checkAndVerifyUpdate(true);
          return;
        }
        // Normal “Check for new version”
        await checkAndVerifyUpdate(false);
      });

      modifyCustomizePage.observeTopic("treeTabs.enabled", extra);

      let styleSvc = Cc["@mozilla.org/content/style-sheet-service;1"].getService(
        Ci.nsIStyleSheetService
      );
      let customCSS = `
        .sidebar-panel {
          & .sidebar-panel-scrollable-content {
          padding-inline-end:3px!important;
          }
        }
          moz-fieldset[section-disabled] .ntt-checkbox:not([label="Enable automatic updates"]){
            border-bottom:none!important;
          }
          moz-fieldset[section-disabled] .ntt-checkbox:not(:first-child,[label="Enable automatic updates"]){
            display:none!important;
          }
          moz-fieldset[section-disabled] .extra-rules-section{
            display:none!important;
          }
          moz-fieldset[section-disabled] .ntt-input{
            display:none!important;
          }
          sidebar-panel-header[data-l10n-id="sidebar-menu-customize-header"]{
            padding-block: 0 !important;
          }
          .sidebar-panel-scrollable-content{
            scrollbar-width: thin;
            scrollbar-color: transparent transparent;
          }
          .sidebar-panel-scrollable-content:hover{
            scrollbar-color: grey transparent;
          }
          fieldset a[support-page="${versionString}"]{
            margin-left:4px;
          }
          fieldset a[support-page="${versionString}"]:not([modified]){
            visibility: hidden;
            font-size:0;
            pointer-events:none;
          }
          fieldset a[support-page="${versionString}"]:not([modified]):after {
            content: ${versionString};
            visibility: visible;
            font:menu;
            color:LinkText;
            text-decoration: underline;
          }
          .ntt-select{
            padding-block: 4px;
            background-color: color-mix(in srgb, var(--button-background-color-active) 25%, transparent)!important;
            --select-max-width:50%;
            width:100px;
            margin-left:auto!important;
            margin-right: 0!important;
            text-overflow: ellipsis;
          }
          .ntt-input{
            position: relative;
            display: flex;
            padding-block: 0;
            min-height: 34px;
            align-items: center;
            align-content: center;
            flex-direction:row;
            flex-wrap:nowrap;
          }
          .ntt-input::before {
            content: '';
            order: 1;
          }
          .ntt-input label{
            order: 0;
            text-align: left;
            padding-inline:6px;
          }
          .ntt-input:has(input[type="number"]) label{
            max-width:40%;
            min-width:40%;
          }
          .ntt-input:has(input[type="text"]) label{
            max-width:40%;
            min-width:40%;
          }
          .ntt-input .input-container{
            order: 1;
            display:flex!important;
            margin-left:auto;
            margin-right:0;
            padding: 0;
            border:1px solid transparent;
            background-color: color-mix(in srgb, var(--button-background-color-active) 25%, transparent);
            border-radius:2px;
            appearance:none!important;
          }
          .ntt-input input{
            background-color: transparent!important;
            text-align: center!important;
            text-overflow: ellipsis;
            padding-inline-start: 0!important;
            padding:0!important;
            font-weight:500!important;
            font-size: 12px!important;
            border-radius:0!important;
            border: none !important;
          }
          .ntt-input input[type="number"]{
             max-width: 29px!important;
             min-width: 29px!important;
          }
          .ntt-input input[type="text"]{
            padding: 1px!important;
            padding-left: 6px!important;
            padding-right: 6px!important;
            font-size:12px!important;
          }
          .ntt-input .input-container:has(input[type="text"]){
            border-radius:5px!important;
            border:2px solid transparent!important;
            max-width: 100px!important;
            min-width: 100px!important;
          }
          .ntt-input input[unset] {
            opacity:0.7;
            font-style: italic!important;
          }
          .ntt-input input[type="range"]{
            margin-left:auto!important;
            min-width:calc( 100% - 80px)!important;
            max-width:calc( 100% - 80px)!important;
          }
          .input-container:has(input[type="range"]){
            background-color:transparent;
            min-width:55%;
            border:none;
          }
          .ntt-input .input-container output{
            min-width:24px;
            max-width:24px;
            margin-left:6px;
          }
          .ntt-input button{
            background-color: rgba(0,0,0,0.2)!important;
            appearance:none!important;
            border:none!important;
            font-size: 18px !important;
            font-weight: 600 !important;
            line-height: 0!important;
            width: 24px!important;
            height: 23px!important;
            padding-block-end: 5px;
            padding-inline-end: 4px;
            text-align:center!important;
          }
          .domain-rule-item .extra-button,
          .ntt-input .extra-button{
            appearance: none;
            background-repeat: no-repeat;
            background-size: 13px;
             background-position: center;
            -moz-context-properties: fill, stroke!important;
            min-width: fit-content!important;
            min-height: 20px!important;
            fill:currentColor;
            background-color: color-mix(in srgb, var(--button-background-color-active) 25%, transparent)!important;
            opacity:0.7;
          }
          .extra-rules-section .ntt-input{
            max-width:calc( 100% - 5px );
          }
          .ntt-input .extra-button{
            order: 2;
            margin-left:5px;
          }
          .ntt-slider{
            width: calc( 100% - 60px);
          }
          .ntt-input .restore-button{
            background-image: url("chrome://global/skin/icons/undo.svg")!important;
          }   
          .ntt-input .delete-button{
            background-image: url("chrome://global/skin/icons/delete.svg")!important;
          }
          .ntt-list{
            --menuitem-padding:3px;
            --menuitem-margin:1px;
            --menuitem-max-width:unset;
            --menuitem-icon-fill:var(--button-icon-fill);
            flex-direction:column;
            align-items: start;
            border:1px solid var(--panel-separator-color);
            border-radius: var(--border-radius-medium);
            margin-block:10px;
          }
          .ntt-list > label{
            align-self: center;
            text-align:center!important;
          }
          .ntt-list menulist{
            display: flex;
            flex-flow: column;
            position:relative;
          }
          .ntt-list > div{
            width:100%;
          }
          .ntt-list div{
            position:relative;
          }
          .ntt-list .collapse-button{
            background-color:transparent!important;
            background-image: url("chrome://global/skin/icons/arrow-up.svg");
          }
          .ntt-list .collapse-container{
            width:100%;
            position:relative;
            background-color:inherit;
            border-top: 2px solid;
            border-top-color: currentcolor;
            border-color: inherit;
            display: flex;
            justify-content: center;
          }
          .ntt-list[pressed]{

         .collapse-container{
              z-index: 3;
              border-top: 3px solid;
              border-color: inherit;
          }
          .collapse-button{
            background-image: url("chrome://global/skin/icons/arrow-down.svg");
          }
          .ntt-list div{
            position:relative;
          }
          menulist{
            overflow: hidden;
            max-height: 50px;
            overflow: hidden;
            position:relative;
            z-index:-1;
          }
          .ntt-list-item{
            padding:0!Important;
            font-size:11px!important;
            max-height:20px;
          }
          .ntt-list-item img,
          .ntt-list-item button{
            max-height:10px;
            min-height: 10px !important;
            min-width: 10px !important;
            max-width: 10px !important;
          }
         .menulist-hider{
            content:"";
            top:0;
            width:100%;
            height:calc(100% + 2px);
            max-height:unset;
            display:block;
            background:linear-gradient(180deg, color-mix(in srgb, transparent 90% ,var(--sidebar-background-color)),  color-mix(in srgb, transparent 10% ,var(--sidebar-background-color)) 100%);
            overflow: visible;
            position:absolute;
            z-index:3;
          }
          @media (prefers-color-scheme: light) {
            .menulist-hider{
              background:linear-gradient(180deg, rgba(180,180,180,0.15),  rgba(175,175,175,0.4) 100%);
            }
          }
        }

          .ntt-list > label{ 
            padding-block:7px;
          }
          .ntt-list-item{
            width:100%;
            overflow: hidden;
            position:relative;
            width:calc( 100% - 2*var(--menuitem-padding));
            cursor:grab;
            border-bottom:1px solid var(--panel-separator-color);
            fill: var(--button-icon-fill);
            padding: var(--menuitem-padding);
            margin: var(--menuitem-margin);
            align-items: center;
            flex-shrink: 0;
            list-style-image: none;
            max-width: var(--menuitem-max-width);
            --menuitem-icon: normal;
            -moz-context-properties: fill;
            fill: var(--menuitem-icon-fill);
            display:flex;
          }
          .ntt-list-item img{
            width:16px;
            height:16px;
            align-self:center;
          }
          .ntt-list .input-container {
            background-color:transparent!important;
          }
          #domain-rules-list .extra-button,
          .ntt-list-item .extra-button{
            background-repeat:no-repeat;
            border:1px solid transparent!important;
            border-radius:30px;
            padding-inline:12px;
          }
          #domain-rules-list .moveup-button,
          .ntt-list-item .moveup-button{
            background-image: url("chrome://global/skin/icons/arrow-up.svg");
          }
          #domain-rules-list .movedown-button,
          .ntt-list-item .movedown-button{
            background-image: url("chrome://global/skin/icons/arrow-down.svg");
          }
          .domain-button-row{
            display:flex;
            flex:1;
            flex-wrap:nowrap;
            gap: 8px;
            justify-content: center;
          }
          .ntt-list-item:first-child{
            border-top:1px solid var(--panel-separator-color);
          }
          .ntt-list-item:last-child{
            border-bottom:none;
          }
          .ntt-list .dragging{
            cursor:grabbing;
          }

          @media (max-width: 300px) {
            .ntt-input:has(input[type="text"]){
              flex-wrap:wrap;
            } 
            .ntt-input:has(input[type="text"])::before {
              width: 100%;
            }
            .ntt-input:has(input[type="text"]) label{
              max-width:100%!important;
              min-width:100%!important;
              text-align:center!important;
              padding-bottom:5px;
            }
            .ntt-input .input-container:has(input[type="text"]){
              max-width:46%!important;
              min-width:46%!important;
              font-size:14px;
              margin-right:2%;
              margin-left: 10%;
            }
            .ntt-input:has(input[type="text"]) .extra-button{
              margin-left:4%;
            }
            .ntt-input:has(input[type="text"]) {
              padding-block:5px;
            }
          }
          @media (max-width: 200px) {
          .ntt-input .input-container:has(input[type="text"]){
            margin-left: 7%;
          }
        }
          @media (prefers-color-scheme: light) {
            .ntt-input .input-container button{
              background-color: rgba(0,0,0,0.05)!important;
            }
            .ntt-input .input-containerX{
              background-color: color-mix(in srgb, var(--button-background-color-checked) 30%, transparent)!important;
            }
          }
          .ntt-input{
            @media not -moz-pref("browser.nova.enabled") {
                border-bottom: 0.5px solid var(--panel-separator-color);
            }
          }
          .ntt-title {
            @media not -moz-pref("browser.nova.enabled") {
                border-top: 0.5px solid var(--panel-separator-color);
                border-bottom: 0.5px solid color-mix(in srgb, var(--panel-separator-color) 80%, transparent);
            }
          }
          .ntt-input input::-moz-number-spin-up,
          .ntt-input input::-moz-number-spin-down {
            display:none;
            transform: rotate(90deg);
            min-height:20px;
            width:30px;
            margin-top:20px;
            position:absolute;
            z-index:111!important;
          }
          .ntt-input input::-moz-number-spin-down{
            margin-left:-80px;
          }
          .ntt-input input::-moz-number-spin-up{
            right:-20px;
          }
          .ntt-title{
            justify-content:center;
            flex-direction:column;
            padding-inline:0!important;
            background-color: color-mix(in srgb, silver 5%, transparent)!important;
          }
          .ntt-title label{
            margin-left:10px;
            font-weight:600!important;
            transform:scale(1.1);
          }
          .ntt-title .sublabel{
            font-weight:400!important;
          }
          .ntt-update-status {
            white-space: pre-wrap;
            display: block;
            margin: 5px 10px;
            opacity: 0.89;
            font-size: 0.95em;
            text-align: center;
          }
          .ntt-update-button {
            appearance: none !important;
            border: var(--button-border);
            font-weight: var(--button-font-weight)!important;
            font-size: var(--button-font-size)!important;
            border-radius: var(--button-border-radius);
            background-color: var(--button-background-color);
            padding: 7px 10px !important;
            min-width: 150px;
            max-width: 240px;
            margin: 5px 10px;
            align-self: center;
          }
          #inputs{
              background-color: color-mix(in srgb ,var(--sidebar-box-background) 70%,transparent)!important;
          }

          /* Domain Color Rules Settings UI */

         .extra-rules-section {
           margin-block: 12px;
           border: 1px solid var(--panel-separator-color, rgba(0,0,0,0.1));
           border-radius: 6px;
           overflow: hidden;
         }
         .extra-rules-header {
           display: flex;
           align-items: center;
           cursor: pointer;
           font-weight: 600;
           padding: 8px 12px;
           background: var(--arrowpanel-dimmed, rgba(0,0,0,0.05));
           user-select: none;
         }
         .extra-rules-header::before {
           content: "▶";
           margin-right: 8px;
           font-size: 0.8em;
           transition: transform 0.2s ease;
           display: inline-block;
         }
         .extra-rules-section.expanded .extra-rules-header::before {
           transform: rotate(90deg);
         }
         .extra-rules-section:not(.expanded) > *:not(.extra-rules-header){
          display: none!important;
         }
         .extra-rules-section
         .ntt-checkbox{
          margin-left:10px;
         }
         .domain-rules-content {
           padding-block: 12px;
           padding-inline: 4px;
         }
         .extra-rules-section.expanded .domain-rules-content {
           display: block;
         }
         .domain-rule-item {
           display: flex;
           flex-wrap: wrap;
           gap: 2px;
           align-items: center;
           margin-bottom: 8px;
           padding: 8px;
           border-radius: 4px;
           border: 1px solid var(--panel-separator-color, rgba(0,0,0,0.1));
         }
         .domain-rule-item > *:not(button){
            min-width:100%;
         }
         .domain-wrapper{
          display:flex;
          flex-wrap:nowrap;
          align-items:center;
          gap:5px;
         }
         .domain-operator,
         .domain-rule-item input[type="text"] {
           flex: 1;
           padding: 0px 7px;
           border-radius: 4px!important;
         }
         .domain-operator{
          max-width: 30%;
          min-width: 70px;
          text-overflow: "..";
         }
         .domain-rule-item input[type="text"] {
          background-color: color-mix(in srgb, var(--button-background-color-active) 15%, transparent)!important;
          text-align:center;
          border:none;
          padding: 1px!important;
          padding-left: 6px!important;
          padding-right: 6px!important;
          font-size:12px!important;
          height:25px;
         }
         .domain-rule-item input[type="color"] {
           width: 36px;
           height: 32px;
           margin-right: 8px!important;

           border-radius: 4px!important;
           padding: 2px;
           cursor: pointer;
           border:1px solid transparent!important;
         }
         .domain-rule-item .check-color-wrapper {
           display: flex;
           align-items: center;
           gap: 4px;
           padding: 4px 8px;
           border-radius: 4px;
           border:none!important;
         }
         .domain-rule-item .check-color-wrapper input[type="checkbox"] {
           margin: 0;
           margin-left: auto!important;
           cursor: pointer;
           border:none;
         }
         .domain-rule-item .check-color-wrapper input[type="color"]:disabled {
           opacity: 0.4;
           cursor: not-allowed;
         }
         .domain-rule-item button:not(.extra-button) {
           padding: 4px 10px;
           border-radius: 4px;
           border: 1px solid var(--panel-separator-color, rgba(0,0,0,0.2));
           cursor: pointer;
         }
         .domain-rule-item .remove-rule-btn{
            min-width: 50%;
         }
         .domain-rule-item button:hover {
           background-color: var(--arrowpanel-dimmed, rgba(0,0,0,0.1));
         }
         .domain-rules-add-btn {
           width: 100%;
           margin-top: 8px;
           padding: 8px;
           border-radius: 4px;
           border: 1px dashed var(--panel-separator-color, rgba(0,0,0,0.3));
           background: transparent;
           cursor: pointer;
           font-weight: 500;
         }
         .domain-rules-add-btn:hover {
           background-color: var(--arrowpanel-dimmed, rgba(0,0,0,0.05));
         }
    `;

      let styleURI = makeURI(
        `data:text/css;charset=UTF=8,${encodeURIComponent(customCSS)}`
      );

      if (!styleSvc.sheetRegistered(styleURI, styleSvc.AGENT_SHEET)) {
        styleSvc.loadAndRegisterSheet(styleURI, styleSvc.AGENT_SHEET);
      }
    },
  };

/************************************************************/
/*************        Run script segment        *************/
/************************************************************/

  // Check for update from the start
  // this way updating is possible even if the rest of the
  // script crashes

  (async () => {
    try {
      //timeout to not mess with browser startup time
      setTimeout(async () => {
        if (getPref("treeTabs.update.autoUpdate") != false) {
          await checkAndVerifyUpdate();
        }
        updateStatus.firstStartCompleted = true;
      }, 1500);
    } catch (error) {
      setTimeout(() => {
        updateStatus.firstStartCompleted = true;
      }, 1500);
      console.error(error);
    }
  })();

  function startNativeTreeTabs() {
    try {
      nativeTreeTabs.init();
    } catch (error) {
      console.error(error);
    }
  }

  //Wait until browser is ready to initialize
  if (gBrowserInit.delayedStartupFinished) {
    startNativeTreeTabs();
  } else {
    let delayedListener = (subject, topic) => {
      if (topic == "browser-delayed-startup-finished" && subject == window) {
        Services.obs.removeObserver(delayedListener, topic);
        startNativeTreeTabs();
      }
    };
    Services.obs.addObserver(delayedListener, "browser-delayed-startup-finished");
  };

/************************************************************/
/*************         Main CSS segment         *************/
/************************************************************/
  function updateDomainColorRulesStyle(unregisterOnly = false) {

    let styleSvc = Cc["@mozilla.org/content/style-sheet-service;1"].getService(Ci.nsIStyleSheetService);

    // This is irrelevant to the other rules
    // that is why, it loads/unloads separately
    // Unregister old style if it exists
    if (window.nativeTreeTabs._domainColorStyle) {
      styleSvc.unregisterSheet(window.nativeTreeTabs._domainColorStyle[0], window.nativeTreeTabs._domainColorStyle[1]);
      window.nativeTreeTabs._domainColorStyle = null;
    }

    if (!unregisterOnly) {
      let rulesStr = getPref("treeTabs.style.domainColorRules", "[]");
      let rules = [];
      try {
        rules = JSON.parse(rulesStr);
      } catch (error) {
        rules = [];
      }

      if (rules == null || rules.length === 0) {
        return;
      }

      // Auto-generate CSS stylesheet
      let css = "#vertical-tabs {\n";
      rules.forEach(rule => {
        // if both checkboxes are unchecked skip
        if (!rule.domain || (!rule.bgColorDisabled && !rule.borderColorDisabled)) {
          return;
        }
        let operator = rule.operator === "endswith" ? "$=" : "^=";
        // add background rule if enabled
        let bgRule = rule.bgColorDisabled ? `--tree-domain-color: ${rule.bgColor}; ` : "";
        // add border rule if enabled
        let borderRule = rule.borderColorDisabled ? `--tree-domain-border-color: ${rule.borderColor}; ` : "";
        css += `  tab[domain${operator}"${rule.domain}"] { ${bgRule}${borderRule}}\n`;
      });
      css += "}\n";

      let uri = Services.io.newURI("data:text/css;charset=UTF=8," + encodeURIComponent(css), null, null);
      // load stylesheet
      styleSvc.loadAndRegisterSheet(uri, Ci.nsIStyleSheetService.USER_SHEET);
      // save for future unload
      window.nativeTreeTabs._domainColorStyle = [uri, Ci.nsIStyleSheetService.USER_SHEET];
    }
  }

  function loadTabPanelsstyle() {

    let styleSvc = Cc["@mozilla.org/content/style-sheet-service;1"].getService(
      Ci.nsIStyleSheetService
    );
    let customCSS = `
    #tabbrowser-tabs{
      max-width:100%;
    }
    #NTT-header{
      max-width:100%;
      min-width: 0;
      display: flex;
      padding-inline:4px;
      padding-top:2px;
      -moz-window-dragging: no-drag;
    }
    #search-all-tabs-button image{
      display: inline-flex;
      width: 16px;
      height: 16px;
      padding-top:2px;
      -moz-context-properties: fill, fill-opacity;
      fill: currentColor;
      content:url("chrome://global/skin/icons/search-glass.svg");
    }
    #tab-panels-group {
        max-width:calc(100%);
        min-width: calc(100%);
        min-height: 30px;
        overflow: clip;
        display: flex;
        align-items:center;
        border:1px solid transparent;
        border-radius:6px;
    }
    box:has(>sidebar-main):not([sidebar-launcher-expanded]) #tab-panels-group {
      justify-content:center;
    }
    #tab-panels-button{
      width:24px;
      height:24px;
    }
    #tab-panels-button img {
        -moz-context-properties: fill, fill-opacity, stroke;
    }
    #tab-panels-button:not([nonDefaultIcon]) img{
      content: url("chrome://browser/skin/tabs.svg");
      fill: var(--toolbarbutton-icon-fill)!important;
      stroke: transparent;
      background-color: transparent!important;
    }
    #tab-panels-button[nonDefaultIcon] img{
      width:24px;
      height:24px;
      fill:transparent!important;
    }
    box:has(>sidebar-main):not([sidebar-launcher-expanded])  {
      #tab-panels-group .dropdown-arrow,
      .tab-panels-text{
        display: none;
      }
      #NTT-header{
        flex-flow:column;
      }
    }
    #NTT-header #tab-panels-group:hover {
        background-color: color-mix( var(--toolbarbutton-background-color-hover, var(--button-background-color)), transparent 35%)!important; 
    }
    #NTT-header .button-background {
        box-sizing: border-box;
        min-height: 24px;
        border: none!important;
        color: var(--button-text-color);
        padding: var(--button-padding);
        display: flex;
        justify-content: center;
        align-items: center;
        position: relative;
        padding: var(--button-padding-icon);
    }
    .tab-panels-text{
      flex-shrink: 1;
      font-size: 13px!important;
      margin-left: 2px;
      margin-top: 0;
      margin-bottom: 0;
      max-height: 20px;
      text-wrap: nowrap;
    }
    #tab-panels-name {
        max-width:calc( 100% - 68px);
        overflow: clip;
        text-overflow: "...";
    }
    @media not -moz-pref("treeTabs.style.panelHeaderTabCounter") {
      #tab-panels-counter {
        display:none;
      }
    }
    #tab-panels-group input:focus-visible {
        border: none!important;
        padding: 5px!important;
        min-width:100%;
        max-width:80%;
        font-size: 13px!important;
    }
    #tab-panels-group input {
        border: none!important;
        margin-top: 0!important;
    }
    #tab-panels-group .dropdown-arrow {
        -moz-context-properties: fill, fill-opacity, stroke;
        fill: var(--toolbarbutton-icon-fill)!important;
        width: 12px;
        height: fit-content;
        content: url("chrome://global/skin/icons/arrow-down-12.svg");
        padding-left: 4px;
        opacity: 0.86;
    }
    #tab-panels-menupopup-view {
        display: flex;
        flex-flow: column;
        padding: 0!important;
        background:var(--toolbox-background-color);
    }
    #tab-panels-menupopup-view:has(menuitem[checked]) {
        padding-top: 7px!important;
    }
    #tab-panels-menupopup menuitem {
        font-size: 14px;
        color: var(--toolbox-textcolor-inactive, var(--toolbox-text-color-inactive));
        padding-left: 15px;
        padding-right: 15px;
        padding-top: 10px;
        padding-bottom: 10px;
        border: 1px solid transparent;
        border-radius: 9px;
        transition: margin 0.25s;
        transition: background 0.25s;
        box-sizing: border-box;
    }
    #tab-panels-menupopup menuitem.dragging {
        transform: scale(1.1);
    }
    #tab-panels-menupopup menuitem[checked] {
        color: var(--toolbox-textcolor, var(--toolbox-text-color));
        opacity: 1;
        background: var(--button-background-color-active, var(--toolbarbutton-background-color-active)) padding-box;
    }
    #tab-panels-menupopup-view input {
        margin-top:5px!important;
        margin-left:4px;
        max-width:90%;
        align-self:center;
    }
    #tab-panels-menupopup .add-panel-button {
        justify-content: center;
        display: flex;
        flex-flow: row;
        border-top: 1px solid var(--panel-border-color);
        order: 100!important;
        align-items: center;
        margin-top: 5px;
        padding-bottom: 5px;
    }
    #tab-panels-menupopup-view:has(> :last-child:nth-child(2))
    .add-panel-button,
    #tab-panels-menupopup .add-panel-button:only-child
    {
        border-top: none!important;
        padding-bottom: 10px;
        padding-top: 0
    }
    #tab-panels-menupopup .add-panel-button img {
        -moz-context-properties: fill, fill-opacity, stroke;
        fill: var(--toolbox-text-color,var(--toolbarbutton-icon-fill))!important;
        width: 18px;
        height: fit-content;
        content: url(chrome://global/skin/icons/plus.svg);
        padding-left: 5px;
    }
    #tab-panels-menupopup .add-panel-button menuitem {
        color: var(--toolbox-textcolor, var(--toolbox-text-color));
        font-size: 13px;
        padding-top: 7px;
        padding-left: 0!important;
        margin-left:0;
    }
    #tab-context-create-new-panel{
      border-bottom: 1px solid var(--panel-separator-color);
      margin-bottom: 4px;
    }
    #tab-context-create-new-panel:only-child{
      border-bottom: none;
      margin-bottom: 0;
    }
    menu.subviewbutton{
      &:not([disabled]):hover {
        color: var(--button-text-color-menu-hover);
        background-color: var(--button-background-color-menu-hover)!important;
      }
    }
    #tab-panels-contextmenu menuitem:not(:last-child){
    }
    #tab-panels-menupopup menuitem[nonDefaultIcon] {
      text-indent: 18px;
      background-repeat: no-repeat;
      background-size: 20px;
      background-position: 5px;
      fill:transparent!important;
      -moz-context-properties: stroke,fill!important;
    }
    .doubleMenuItem{
      display:flex;
      flex-direction:row;
      padding:0!important;
      width:100%;
    }
    .doubleMenuItem menuitem:first-child{
      flex:1;
      padding: var(--menuitem-padding);
      padding-inline-end:4px!important;
    }
    .doubleMenuItem menuitem:last-child{
      padding: var(--menuitem-padding);
      padding-inline-start:0!important;
      margin-left:auto!important;
    }
    `;
    let styleURI = makeURI(
      `data:text/css;charset=UTF=8,${encodeURIComponent(customCSS)}`
    );

    if (!styleSvc.sheetRegistered(styleURI, styleSvc.AGENT_SHEET)) {
      styleSvc.loadAndRegisterSheet(styleURI, styleSvc.AGENT_SHEET);
    }

    return [styleURI, styleSvc.AGENT_SHEET];

  }

  function loadNTTstyleInitial(toolbarShow) {
    // Tries to calculate personal toolbar height
    // force show if hidden
    setPref("browser.toolbars.bookmarks.visibility", "always");
    let perToolbarHeight;
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const perToolbar = document.getElementById("PersonalToolbar");
        perToolbarHeight = tryToGetComputedStyle(perToolbar, "height", 26);
        if (isNaN(perToolbarHeight)) {
          perToolbarHeight = 26;
        }
        perToolbarHeight = Math.min(100, Math.max(26, perToolbarHeight));
        setPref("browser.toolbars.bookmarks.visibility", toolbarShow);
        let uidensity = parseInt(getPref("browser.uidensity"), 10);
        let perToolbarHeightAlt = (uidensity == 1) ? 24 : (uidensity == 0) ? 26 : 32;
        perToolbarHeight = Math.max(perToolbarHeight, perToolbarHeightAlt);
        nativeTreeTabs.customStyle.push(loadNTTstyle(perToolbarHeight));
      });
    });
  }

  function loadNTTstyle(perToolbarHeight = null) {

    const treeIndentation = (nativeTreeTabs.checkOrSetPref("treeTabs.style.treeIndentation", "50")) / 5;
    const rootTabTopMargin = nativeTreeTabs.checkOrSetPref("treeTabs.rootTabTopMargin", "10");
    const branchTabTopMargin = nativeTreeTabs.checkOrSetPref("treeTabs.branchTabTopMargin", "4");
    const tabBorderRadius = nativeTreeTabs.checkOrSetPref("treeTabs.tabBorderRadius", tryToGetComputedStyle(document.querySelector(["tab"]), '--tab-border-radius', 8));
    const tabHeight = nativeTreeTabs.checkOrSetPref("treeTabs.tabHeight", "30");
    const labelFontSize = Math.min(tabHeight, nativeTreeTabs.checkOrSetPref("treeTabs.labelFontSize", "13.4"));
    const tabIconStart = nativeTreeTabs.checkOrSetPref("treeTabs.style.tabIconStart", 2);
    const tabLeftRightPadding = nativeTreeTabs.checkOrSetPref("treeTabs.style.tabLeftRightPadding", 7);
    const pinnedTabWidth = nativeTreeTabs.checkOrSetPref("treeTabs.style.pinnedTabWidth", 40);
    const childCounterSize = Math.min(tabHeight - 1.5, nativeTreeTabs.checkOrSetPref("treeTabs.style.childCounterSize", 13));
    const customColorIntensity = parseInt(nativeTreeTabs.checkOrSetPref("treeTabs.style.customColorIntensity", 18), 10);
    const customColorIntensityLight = Math.min(100, 10 * customColorIntensity ** (0.50));
    const customColorIntensityAuto = Math.min(100, 6 * customColorIntensity ** (0.50));
    const customColorIntensityBorder = Math.min(100, customColorIntensity * 1.5 + 30);

    if (perToolbarHeight == null || isNaN(perToolbarHeight)) {
      const perToolbar = document.getElementById("PersonalToolbar");
      perToolbarHeight = tryToGetComputedStyle(perToolbar, "height", 26);
      perToolbarHeight = Math.min(100, Math.max(26, perToolbarHeight));
    }

    let closeButtonPadding = Math.min(4, Math.max(0, Math.ceil((tabHeight - 14) / 2)));

    let extraStyle = ``;
    if (tabHeight < 21) {
      extraStyle +=
        `
      .tab-content{
        line-height:var(--tab-height)!important;
        contain: unset!important;
      }
      .tab-label-container> .tab-label{
        line-height:var(--tab-height)!important;
      }
      `
    }

    let styleSvc = Cc["@mozilla.org/content/style-sheet-service;1"].getService(
      Ci.nsIStyleSheetService
    );
    let customCSS = `
    :root {
        --root-tab-top-margin: ${rootTabTopMargin}px;
        --branch-tab-top-margin:  ${branchTabTopMargin}px;
        --tab-height: ${tabHeight}px;
        --label-font-size: ${labelFontSize}px;
        --tab-close-button-padding: ${closeButtonPadding}px!important;
        --tab-content-button-padding: ${closeButtonPadding}px!important;
        --tab-border-radius-forced: ${tabBorderRadius}px;
        --tab-margin-inline-inner: ${tabLeftRightPadding}px!important;
        --tab-inner-inline-margin: ${tabLeftRightPadding}px!important;
        --group-first-tab-top-margin:  ${(1 + rootTabTopMargin * 0.7)}px;
        --tree-tab-default-color: rgb(130, 120, 140);
        --tab-icon-start: ${tabIconStart}px;
        --tab-pinned-expanded-background-width: ${pinnedTabWidth}px!important;
        --tab-background-width-pinned-expanded: ${pinnedTabWidth}px!important;
        --tab-child-counter-size:${childCounterSize}px!important;
    }
     #tabbrowser-tabs[expanded]{
      --tab-margin-inline-inner: ${tabLeftRightPadding}px!important;
    }
    #tabbrowser-tabs[expanded] tab-split-view-wrapper {
        --tab-margin-inline-inner:  ${tabLeftRightPadding}px!important;
    }
    #vertical-tabs {
     tab[tree-depth="0"] { --tab-indent: 0; }
      tab[tree-depth="1"] { --tab-indent: calc( 1 * ${treeIndentation} + 1 ); }
      tab[tree-depth="2"] { --tab-indent: calc( 2 * ${treeIndentation} + 1 ); }
      tab[tree-depth="3"] { --tab-indent: calc( 3 * ${treeIndentation} + 1 ); }
      tab[tree-depth="4"] { --tab-indent: calc( 4 * ${treeIndentation} + 1 ); }
      tab[tree-depth="5"] { --tab-indent: calc( 5 * ${treeIndentation} + 1 ); }
      tab[tree-depth="6"] { --tab-indent: calc( 6 * ${treeIndentation} + 1 ); }
      tab[tree-depth="7"] { --tab-indent: calc( 7 * ${treeIndentation} + 1 ); }
      tab[tree-depth="8"] { --tab-indent: calc( 8 * ${treeIndentation} + 1 ); }
      tab[tree-depth="9"] { --tab-indent: calc( 9 * ${treeIndentation} + 1 ); }
    }

    #tabbrowser-tabs[expanded] #tabbrowser-arrowscrollbox[orient="vertical"] tab-group  > tab,
    #tabbrowser-tabs[expanded] #tabbrowser-arrowscrollbox[orient="vertical"] > tab {
        max-width: calc(100% - var(--tab-indent))!important;
        padding-inline-start: calc( ( ( 3.7 * var(--tab-indent) * var(--tab-indent) * var(--tab-indent) + ( 30 * var(--tab-indent) * var(--tab-indent))) / ( 11 * var(--tab-indent) * var(--tab-indent) + ( 10 * var(--tab-indent)) + 100)) * 1%) !important;
    }

    #tabbrowser-tabs[expanded] #tabbrowser-arrowscrollbox[orient="vertical"] tab-group  > tab[dragtarget]:not([pinned]),
    #tabbrowser-tabs[expanded] #tabbrowser-arrowscrollbox[orient="vertical"] > tab[dragtarget]:not([pinned]) {
      padding-inline-start: calc(var(--tab-indent) * 1px)!important;
    }
    #tabbrowser-tabs[expanded] #tabbrowser-arrowscrollbox[orient="vertical"] tab-split-view-wrapper[dragtarget]{
      padding-inline: calc(var(--tab-indent) * 1px + var(--tab-margin-inline-inner, var(--tab-inner-inline-margin)))!important;
    }
        
    #vertical-tabs{
      tab-split-view-wrapper:has(tab[tree-depth="0"]){ --tab-indent: 0; }
      tab-split-view-wrapper:has(tab[tree-depth="1"]){ --tab-indent:calc( 1 * ${treeIndentation} + 1 ); }
      tab-split-view-wrapper:has(tab[tree-depth="2"]){ --tab-indent:calc( 2 * ${treeIndentation} + 1 ); }
      tab-split-view-wrapper:has(tab[tree-depth="3"]){ --tab-indent:calc( 3 * ${treeIndentation} + 1 ); }
      tab-split-view-wrapper:has(tab[tree-depth="4"]){ --tab-indent:calc( 4 * ${treeIndentation} + 1 ); }
      tab-split-view-wrapper:has(tab[tree-depth="5"]){ --tab-indent:calc( 5 * ${treeIndentation} + 1 ); }
      tab-split-view-wrapper:has(tab[tree-depth="6"]){ --tab-indent:calc( 6 * ${treeIndentation} + 1 ); }
      tab-split-view-wrapper:has(tab[tree-depth="7"]){ --tab-indent:calc( 7 * ${treeIndentation} + 1 ); }
      tab-split-view-wrapper:has(tab[tree-depth="8"]){ --tab-indent:calc( 8 * ${treeIndentation} + 1 ); }
      tab-split-view-wrapper:has(tab[tree-depth="9"]){ --tab-indent:calc( 9 * ${treeIndentation} + 1 ); }
    }

    #tabbrowser-tabs[expanded] #tabbrowser-arrowscrollbox[orient="vertical"] tab-split-view-wrapper{
        max-width: calc(100% - var(--tab-indent))!important;
        padding-inline: calc( (( ( 3.7 * var(--tab-indent) * var(--tab-indent) * var(--tab-indent) + ( 30 * var(--tab-indent) * var(--tab-indent))) / ( 11 * var(--tab-indent) * var(--tab-indent) + ( 10 * var(--tab-indent)) + 100)) * 1% ) + var(--tab-margin-inline-inner, var(--tab-inner-inline-margin))) !important;
    }
    #tabbrowser-tabs[expanded] #tabbrowser-arrowscrollbox[orient="vertical"] > tab-split-view-wrapper{
        margin-inline: 0 !important;
    }
    #tabbrowser-tabs[expanded] #tabbrowser-arrowscrollbox[orient="vertical"]  tab-split-view-wrapper{
        margin-inline-end: 0 !important;
    }
    #tabbrowser-tabs:not([expanded]) #tabbrowser-arrowscrollbox[orient="vertical"] tab-split-view-wrapper{
          justify-items: center!important;
    }

    @container (min-width: 260px) {
      #tabbrowser-tabs[expanded] #tabbrowser-arrowscrollbox[orient="vertical"] tab-group  > tab,
        #tabbrowser-tabs[expanded] #tabbrowser-arrowscrollbox[orient="vertical"] > tab {
            padding-inline-start: calc(var(--tab-indent) * 1px)!important;
        }
      #tabbrowser-tabs[expanded] #tabbrowser-arrowscrollbox[orient="vertical"] tab-split-view-wrapper{
            padding-inline: calc(var(--tab-indent) * 1px + var(--tab-margin-inline-inner, var(--tab-inner-inline-margin)))!important;
      }
    }

    #tabbrowser-tabs[expanded] #tabbrowser-arrowscrollbox[orient="vertical"] tab-split-view-wrapper tab:first-child .tab-background {
          margin-inline: 0 !important;
    }
    #tabbrowser-tabs[expanded] #tabbrowser-arrowscrollbox[orient="vertical"] tab-split-view-wrapper{
       padding-inline-end:var(--tab-margin-inline-inner, var(--tab-inner-inline-margin))!important;
    }
    #vertical-tabs tab:not(collapsed, [pinned]) {
        margin-bottom: 0!important;
        padding-block-start: 0!important;
        padding-block-end: 0!important;
    }

    #vertical-tabs #tabbrowser-tabs[expanded] tab:not(collapsed, [pinned], [hidden-child], [tabPanel-hidden],[tree-depth="0"], tab-group[collapsed] tab) {
        padding-top: var(--branch-tab-top-margin)!important;
    }
    #vertical-tabs #tabbrowser-tabs:not([expanded]) tab:not(collapsed, [pinned], [hidden-child], [tabPanel-hidden],[tree-depth="0"]) {
        padding-top: var(--tab-margin-block)!important;
    }
    #vertical-tabs tab:not([pinned])
      .tab-background {
        margin-block: 0!important;
        min-height:var(--tab-height)!important;
    }
    #tabbrowser-arrowscrollbox[orient="vertical"]>tab:not(collapsed, [pinned], [tabPanel-hidden])[tree-depth="0"]{
        padding-top: var(--root-tab-top-margin) !important;
        margin-bottom: 0!important;
    }
    #tabbrowser-tabs tab-split-view-wrapper{
      padding:0!important;
      padding-top:0!important;
    }
    #tabbrowser-tabs[expanded] 
    #tabbrowser-arrowscrollbox[orient="vertical"] tab-split-view-wrapper tab{
      padding:0!important;
      margin-inline: 0!important;
    }

    #tabbrowser-arrowscrollbox[orient="vertical"] {
        /*TOP tab margin from top*/
        tab:not(collapsed, [pinned], [tabPanel-hidden], tab-group tab, tab-split-view-wrapper tab)[tree-depth="0"] {
            padding-top: 6px!important;
        }
        /*Other tabs with zero depth level margin from top*/
        tab-group:not(:has(tab[tabPanel-hidden="true"])) + tab:not(collapsed, [pinned], [tabPanel-hidden], tab-group tab,tab-split-view-wrapper tab)[tree-depth="0"]{
          padding-top: var(--root-tab-top-margin)!important;
        }
        tab:not(collapsed, [pinned], [tabPanel-hidden])[tree-depth="0"]~tab:not(collapsed, [pinned], [tabPanel-hidden],tab-split-view-wrapper tab, tab-group[collapsed] tab)[tree-depth="0"] {
            padding-top: var(--root-tab-top-margin) !important;
        }
        tab-split-view-wrapper:not(:has(tab[tabPanel-hidden="true"])),
        tab:not(collapsed, [pinned], [tabPanel-hidden]),
        tab-group:not(:has(tab[tabPanel-hidden="true"])){
          + tab-split-view-wrapper tab:not(collapsed, [tabPanel-hidden])[tree-depth="0"]{
            margin-top: var(--root-tab-top-margin) !important;
          }
        }
        tab-group tab-split-view-wrapper + 
        tab:not(collapsed, [pinned], [tabPanel-hidden])[tree-depth="0"]{
          padding-top: var(--root-tab-top-margin) !important;
        }
    }

    #tabbrowser-tabs[orient="vertical"]:not([expanded]){
        tab-split-view-wrapper:not(:has(tab[tabPanel-hidden="true"])),
        tab:not(collapsed, [pinned], [tabPanel-hidden]),
        tab-group:not(:has(tab[tabPanel-hidden="true"])){
          + tab-split-view-wrapper tab:not(collapsed, [tabPanel-hidden],:first-child)[tree-depth="0"]{
            margin-top: 0!important;
          }
        }
        tab-group tab-split-view-wrapper + 
        tab:not(collapsed, [pinned], [tabPanel-hidden],:first-child))[tree-depth="0"]{
          padding-top: var(--root-tab-top-margin) !important;
        }
    }

    #vertical-tabs tab:not([pinned])
    .tab-close-button{
      max-height:var(--tab-height)!important;
      max-width:var(--tab-height)!important;
    }
    #vertical-tabs tab:not([pinned]){
      .tab-throbber, .tab-icon-pending, .tab-icon-image, .tab-sharing-icon-overlay, .tab-icon-overlay
      {
        max-height:calc( var(--tab-height) - var(--tab-close-button-padding) )!important;
        max-width:calc( var(--tab-height) - var(--tab-close-button-padding) )!important;
        min-height:10px!important;
        min-width:10px!important;
      }
    }
    /*remove Nova unnecessary sidebar padding*/
   #tabbrowser-tabs[orient="vertical"]:not([overflow]){
       grid-gap:2px!important;
    }
    @media -moz-pref("browser.nova.enabled") {
    #tabbrowser-tabs[orient="vertical"] #tabbrowser-arrowscrollbox {
      --tab-height-with-margin-padding: 38px!important;
      --tab-group-label-padding:4px!important;
      --tab-content-button-size:24px!important;
    }
    /* Allow solo pinned tabs to have no block margin */
    #vertical-tabs tab[pinned]{
      container: pinned-Tab / inline-size;
    }
    #vertical-tabs tab[pinned] {
      @container  pinned-Tab (min-width: 100px) {
        .tab-background {
          margin-block: 0!important;
        }
      }
    }

    #vertical-pinned-tabs-splitter{
      min-height:2px!important;
    }
    #tabbrowser-tabs[orient="vertical"] .tab-audio-button{
      --icon-size: 14px!important;
      --button-size-icon-small:24px!important;
    }
    }
    /*Tab style */
    #vertical-tabs tab:not([pinned]) {
        --tab-min-height: var(--tab-height) !important;
    }
    #vertical-tabs tab .tab-label {
        font-size: var(--label-font-size)!important;
    }

    /*default favicon loading*/
    #vertical-tabs tab[pendingicon="true"] .tab-icon-image {
        opacity: 0!important;
    }
    /*Close button style */
    /* New tab button */
    /*No text*/
    #vertical-tabs-newtab-button .toolbarbutton-text, #vertical-tabs #tabs-newtab-button .toolbarbutton-text {
        display: none!important;
    }
    #tabbrowser-arrowscrollbox[orient="vertical"] > #tabbrowser-arrowscrollbox-periphery > #tabs-newtab-button, #vertical-tabs-newtab-button {
      border-radius: var(--tab-border-radius-forced)!important;
    }

    /* FF 160+ fix */
    #pinned-tabs-container[orient="vertical"] .tabbrowser-tab[dragtarget]{
      margin-top:34px!important;
    }

    /* Audio playing icon enlarge */
    .tab-audio-button {
        transform: scale(1.132);
        margin-right: 3px;
    }
    /*Make the audio playing tab blink */
    @keyframes blink-animation {
        0% {
            filter: brightness(1) opacity(1);
        }
        50% {
            filter: brightness(1) opacity(1);
        }
        70% {
            filter: brightness(1.4) opacity(1);
        }
        100% {
            filter: brightness(1) opacity(1);
        }
    }
    tab[soundplaying] .tab-background {
        animation: blink-animation 1s infinite;
    }

    /*Twisty */
    #tabbrowser-arrowscrollbox[orient="vertical"] tab[twisted-root]:not([hidden-child],[tabPanel-hidden],[nestTab]) .tab-icon-stack::before {
        content: url("chrome://global/skin/icons/arrow-right.svg")!important;
        transform: scaleX(1) scaleY(0.8)!important;
        -moz-context-properties: fill, stroke!important;
        min-width: fit-content!important;
        min-height: 20px!important;
        display: block!important;
        margin-top: 1px!important;
        margin-left: -17px!important;
        fill: black!important;
        background: transparent!important;
        position: absolute!important;
    }
    @media (prefers-color-scheme: dark) {
      #tabbrowser-arrowscrollbox[orient="vertical"] tab[twisted-root] .tab-icon-stack::before {
        filter:invert(1);
      }
    }
    #tabbrowser-tabs[orient="vertical"][expanded] tab[twisted-root]:not([pinned],[nestTab]) {
      .tab-icon-stack {
        margin-left: 17px!important;
      }
      .tab-icon-image {
        margin-left: 0!important;
      }
    }
    #tabbrowser-tabs[orient="vertical"]:not([expanded]) tab[twisted-root]:not([pinned],[nestTab]) {
     .tab-icon-stack::before {
        display:none!important;
      }
      .tab-icon-stack {
        margin-left: 0!important;
        margin-top: 0!important;
      }
      .tab-icon-image {
        display: inherit!important;
        margin-left: 0!important;
        margin-inline-start: var(--tab-icon-start)!important;
      }
      .tab-note-icon-overlay{
        inset-inline-end: 0!Important;
        padding: 0!Important;
        top:9px!important;
        margin-left: -6px;
      }
    }

    @media -moz-pref("treeTabs.style.twistyStyle",2) {
    #tabbrowser-arrowscrollbox[orient="vertical"] tab[twisted-root]:not([hidden-child],[tabPanel-hidden],[nestTab]):hover{
      .tab-icon-image {
         content: url("chrome://global/skin/icons/arrow-right-12.svg")!important;
      }
    }
    #tabbrowser-arrowscrollbox[orient="vertical"] tab[twisted-root]:not([hidden-child],[tabPanel-hidden],[nestTab]) .tab-icon-stack::before {
        content: url("chrome://global/skin/icons/resizer.svg")!important;
        transform: scaleX(1.4) scaleY(1)!important;
        transform: scaleX(1.2) scaleY(0.7) rotate(90deg)!important;
        -moz-context-properties: fill, stroke!important;
        min-height: 20px!important;
        display: block!important;
        margin-top: 9px!important;
        margin-left: -8px!important;
        fill: black!important;
        background: transparent!important;
        position: absolute!important;
    }
    #tabbrowser-tabs[orient="vertical"][expanded] tab[twisted-root]:not([pinned],[nestTab]) {
      .tab-icon-stack {
        margin-left: 0!important;
      }
      .tab-icon-image {
        margin-left: 0!important;
        margin-inline-start: var(--tab-icon-start)!important;
      }
    }
    #tabbrowser-tabs[orient="vertical"]:not([expanded]) tab[twisted-root]:not([pinned],[nestTab]) {
     .tab-icon-stack::before {
        display:none!important;
      }
      .tab-icon-stack {
        margin-left: 0!important;
        margin-top: 0!important;
      }
      .tab-icon-image {
        display: inherit!important;
      }
      .tab-note-icon-overlay{
        inset-inline-end: 0!Important;
        padding: 0!Important;
        top:9px!important;
        margin-left: -6px;
      }
    }
    }

    @media -moz-pref("treeTabs.style.twistyStyle",0),
    -moz-pref("treeTabs.style.twistyStyle",3) {
    #tabbrowser-arrowscrollbox[orient="vertical"] tab[twisted-root]:not([hidden-child],[tabPanel-hidden],[nestTab]):hover{
      .tab-icon-image {
         content: url("chrome://global/skin/icons/arrow-right-12.svg")!important;
      }
    }

    #tabbrowser-arrowscrollbox[orient="vertical"] tab[twisted-root]:not([hidden-child],[tabPanel-hidden],[nestTab]) .tab-icon-stack::before {
        display:none!important;
        /*
        transform: scaleX(1.3) scaleY(0.9)!important;
        margin-left:14px!important;
        margin-top: 7px!important;
        opacity:0;
        */
    }
    #tabbrowser-tabs[orient="vertical"][expanded] tab[twisted-root]:not([pinned],[nestTab]) {
      .tab-icon-stack {
        margin-left: 0!important;
      }
      .tab-icon-image {
        margin-left: 0!important;
        margin-inline-start: var(--tab-icon-start)!important;
      }
    }
    #tabbrowser-tabs[orient="vertical"]:not([expanded]) tab[twisted-root]:not([pinned],[nestTab]) {
     .tab-icon-stack::before {
        display:none!important;
      }
      .tab-icon-stack {
        margin-left: 0!important;
        margin-top: 0!important;
      }
      .tab-icon-image {
        display: inherit!important;
      }
      .tab-note-icon-overlay{
        inset-inline-end: 0!Important;
        padding: 0!Important;
        top:9px!important;
        margin-left: -6px;
      }
    }
    }

    /* ABSOLUTE CINEMA */
    #tabbrowser-tabs[expanded]
    #tabbrowser-arrowscrollbox[orient="vertical"]{
    tab[tree-depth='0']:not([twisted-root]):has(+tab:not([tree-depth='0']),+tab-split-view-wrapper tab:not([tree-depth='0'])),
    tab[tree-depth='1']:not([twisted-root]):has(+tab[tree-depth='2'],+tab-split-view-wrapper tab[tree-depth='2']),
    tab[tree-depth='2']:not([twisted-root]):has(+tab[tree-depth='3'],+tab-split-view-wrapper tab[tree-depth='3']),
    tab[tree-depth='3']:not([twisted-root]):has(+tab[tree-depth='4'],+tab-split-view-wrapper tab[tree-depth='4']),
    tab[tree-depth='4']:not([twisted-root]):has(+tab[tree-depth='5'],+tab-split-view-wrapper tab[tree-depth='5']),
    tab[tree-depth='5']:not([twisted-root]):has(+tab[tree-depth='6'],+tab-split-view-wrapper tab[tree-depth='6']),
    tab[tree-depth='6']:not([twisted-root]):has(+tab[tree-depth='7'],+tab-split-view-wrapper tab[tree-depth='7']),
    tab[tree-depth='7']:not([twisted-root]):has(+tab[tree-depth='8'],+tab-split-view-wrapper tab[tree-depth='8']),
    tab[tree-depth='8']:not([twisted-root]):has(+tab[tree-depth='9'],+tab-split-view-wrapper tab[tree-depth='9']),
    tab[tree-depth='9']:not([twisted-root]):has(+tab[tree-depth='10'],+tab-split-view-wrapper tab[tree-depth='10']){
     .tab-icon-image:hover {
        content: url("chrome://global/skin/icons/arrow-down-12.svg")!important;
      }
    }
    tab-split-view-wrapper:has(tab[tree-depth='0']:first-child:not([twisted-root])):has(+tab:not([tree-depth='0']),+tab-split-view-wrapper tab:not([tree-depth='0'])),
    tab-split-view-wrapper:has(tab[tree-depth='1']:first-child:not([twisted-root])):has(+tab[tree-depth='2'],+tab-split-view-wrapper tab[tree-depth='2']),
    tab-split-view-wrapper:has(tab[tree-depth='2']:first-child:not([twisted-root])):has(+tab[tree-depth='3'],+tab-split-view-wrapper tab[tree-depth='3']),
    tab-split-view-wrapper:has(tab[tree-depth='3']:first-child:not([twisted-root])):has(+tab[tree-depth='4'],+tab-split-view-wrapper tab[tree-depth='4']),
    tab-split-view-wrapper:has(tab[tree-depth='4']:first-child:not([twisted-root])):has(+tab[tree-depth='5'],+tab-split-view-wrapper tab[tree-depth='5']),
    tab-split-view-wrapper:has(tab[tree-depth='5']:first-child:not([twisted-root])):has(+tab[tree-depth='6'],+tab-split-view-wrapper tab[tree-depth='6']),
    tab-split-view-wrapper:has(tab[tree-depth='6']:first-child:not([twisted-root])):has(+tab[tree-depth='7'],+tab-split-view-wrapper tab[tree-depth='7']),
    tab-split-view-wrapper:has(tab[tree-depth='7']:first-child:not([twisted-root])):has(+tab[tree-depth='8'],+tab-split-view-wrapper tab[tree-depth='8']),
    tab-split-view-wrapper:has(tab[tree-depth='8']:first-child:not([twisted-root])):has(+tab[tree-depth='9'],+tab-split-view-wrapper tab[tree-depth='9']),
    tab-split-view-wrapper:has(tab[tree-depth='9']:first-child:not([twisted-root])):has(+tab[tree-depth='10'],+tab-split-view-wrapper tab[tree-depth='10']){
     tab:first-child .tab-icon-image:hover {
        content: url("chrome://global/skin/icons/arrow-down-12.svg")!important;
      }
    }
    }
    #tabbrowser-arrowscrollbox[orient="vertical"]{
     tab[hidden-child] ,
     tab[hidden-child] *,
     tab[tabPanel-hidden] *::before,
     tab[tabPanel-hidden],
     tab[tabPanel-hidden] *,
     tab-split-view-wrapper:has(>tab[tabPanel-hidden]) {
        max-height: 0!important;
        min-height: 0!important;
        margin-block: 0!important;
        margin-top: 0!important;
        margin-block-start: 0!important;
        border:none!important;
        padding: 0!important;
        outline:none!important;
     }
    }

    #pinned-tabs-container[orient="vertical"] tab[tabPanel-hidden] *::before,
    #pinned-tabs-container[orient="vertical"] tab[tabPanel-hidden],
    #pinned-tabs-container[orient="vertical"] tab[tabPanel-hidden] * {
        display:none!important;
    }
    #pinned-tabs-container:has(>tab[tabPanel-hidden="true"]) {
        display: none;
    }
    #pinned-tabs-container:has(tab:not([tabPanel-hidden="true"])) {
        display: flex!important;
    }
    #vertical-pinned-tabs-splitter {
        #pinned-tabs-container:has(>tab[tabPanel-hidden="true"])+& {
            display: none!important;
        }
    }
    #vertical-pinned-tabs-splitter {
        #pinned-tabs-container:has(tab:not([tabPanel-hidden="true"])) + & {
            display:block!important;
        }
    }
    #pinned-tabs-container[orient="vertical"]{
      min-height:0!important;
    }

    /*Nest Tabs*/

    #tabbrowser-tabs[orient="vertical"]:not([expanded])
      tab[nestTab].tab-icon-image{
          margin-inline-start: var(--tab-icon-start);
    }

    #tabbrowser-tabs[orient="vertical"] {

    tab[nestTab]:not([customColor]) .tab-background {
       background-color:light-dark(rgba(200,190,160,0.3),rgba(120,120,120,0.4))!important;
    }
    @media (prefers-color-scheme: light) {
     tab[nestTab][twisted-root] .tab-icon-image{
         fill:rgb(180,160,160)!important;
       }
    }

    tab[nestTab]:not([customIcon]){
      .tab-icon-image{
          content: url("chrome://global/skin/icons/folder.svg")!important;
      }
      &[twisted-root]
      .tab-icon-image:not([customIcon]){
          content:  url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16" fill="context-fill"><path d="M1 3.5C1 2.67157 1.67157 2 2.5 2H6L8 4H13.5C14.3284 4 15 4.67157 15 5.5V12.5C15 13.3284 14.3284 14 13.5 14H2.5C1.67157 14 1 13.3284 1 12.5V3.5Z"/></svg>')!important;
      }  
    }
    tab[nestTab] .tab-label:not([nestLabel]){
        display:none!important;
    }
    tab[nestTab][customIcon] .tab-icon-image{
      fill:transparent!important;
    }
    tab[nestTab][customIcon]:not([twisted-root]) .tab-icon-image:hover{
      fill:currentcolor!important;
    }
    tab[nestTab][customIcon] .tab-icon-image:not(:hover),
    tab[nestTab][customIcon][twisted-root] .tab-icon-image
    {
      transform:scale(1.5);
    }
    tab[nestTab][twisted-root]:not(:hover) .tab-background{
      filter:brightness(0.9);
    }
    @media (prefers-color-scheme: light) {
      tab[nestTab][twisted-root]:not(:hover) .tab-background{
        filter:brightness(0.97);
      }
    }

    }
    /**********/

    /*Tab Groups*/

    tab-group,tab-group > *{
      --tab-group-color:var(--tab-group-background-color,var(--tab-group-color));
      --tab-group-color-pale:var(--tab-group-text-color-invert,var(--tab-group-color-pale));
    }

    .tab-group-overflow-count-container {
      #tabbrowser-tabs:not([expanded]) &::after {
        inset-inline: 0px auto!important;
      }
    }
    #tabbrowser-tabs[orient="vertical"] {

    tab-group:has(tab[tabPanel-hidden="true"]) *,
    tab-group:has(tab[tabPanel-hidden="true"])
    {
      min-height:0!important;
      max-height:0!important;
      min-width:0!important;
      max-width:0!important;
      outline:none!important;
      padding:0!important;
      padding-inline:0!important;
      padding-block-end:0!important;
      padding-block-start:0!important;
      margin-block-start:0!important;
      margin-inline:0!important;
      margin:0!important;
      line-height:0!important;
      visibility: collapse !important;
    }
    tab-group tab, tab-split-view-wrapper{
      border-left: 2px solid var(--tab-group-line-color)!important;
      border-radius:0!important;
    }
    tab-group > tab-split-view-wrapper tab{
      border-left: none!important;
    }
    tab-group > tab-split-view-wrapper {
     margin-inline-start:var(--space-medium)!important;
    }
    &:not([expanded])
    tab-group > tab-split-view-wrapper
    {
     margin-inline:0!important;
    }
    .tab-group-line{
      display: none!important;
    }
    .tab-group-label-container {
      #tabbrowser-tabs[orient="vertical"] tab-group:not([collapsed]) > &::after, #tabbrowser-tabs[orient="vertical"] tab-group[collapsed][hasactivetab]:not([movingtabgroup]) > &::after{
        inset-inline: 0 auto!important;
      }
    }

    @media -moz-pref("treeTabs.style.customGroups",1),
     -moz-pref("treeTabs.style.customGroups",2),
     -moz-pref("treeTabs.style.customGroups",3),
     -moz-pref("treeTabs.style.customGroups",4)
    {
      .tab-group-label {
        margin-block: 0!important;
      }
    }

    .tab-group-label-container {
      #tabbrowser-tabs[expanded] & {
        margin-block-start: var( --root-tab-top-margin)!important;
      }
    }
    @media not -moz-pref("treeTabs.style.customGroups",0){
      .tab-group-label-hover-highlight {
        block-size: clamp(0, 16px, calc( var(--tab-height) - var(--tab-close-button-padding) )) auto!important;
        #tabbrowser-tabs[orient="vertical"][expanded] & {
          margin-inline-end: 0!important;
          padding-inline: 0!important;
        }
      }
      .tab-group-label-container {
        #tabbrowser-tabs[expanded] & {
        margin-block-end: 0!Important;
        margin-right:0!important;
        margin-inline-start: var(--tab-margin-inline-inner, var(--tab-inner-inline-margin))!important;
        margin-inline-end: var(--tab-margin-inline-inner, var(--tab-inner-inline-margin))!important;
        }
      }
    }

    @media -moz-pref("treeTabs.style.customGroups",1),
          -moz-pref("treeTabs.style.customGroups",2)
     {
    .tab-group-label {
      #tabbrowser-tabs[expanded] & {
      max-width:100%!important;
      align-self: unset!important;
      margin-top: 0!important;
      margin-inline-end:0!important;
      text-align: left!important;
      text-indent: calc( var(--tab-icon-end-margin, var(--tab-icon-margin-inline-end)) + 16px)!important;
      background-image: url("chrome://global/skin/icons/folder.svg")!important;
      background-size:  clamp(0px, 16px, calc( var(--tab-height) - var(--tab-close-button-padding) )) auto;
      -moz-context-properties: fill, fill-opacity, stroke!important;
      fill: light-dark(silver,silver)!important;
      background-repeat: no-repeat!important;
      background-position: left var(--tab-icon-end-margin, var(--tab-icon-margin-inline-end)) center!important;
      height: var(--tab-height)!important;
      font-size: var(--label-font-size)!important;
      line-height:calc( var(--tab-height) - 1px )!important;
    }
    }

    tab-group[collapsed] .tab-group-label {
      #tabbrowser-tabs[expanded] & {
      margin-inline-end:0!important;
      background-image: url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16" fill="context-fill"><path d="M1 3.5C1 2.67157 1.67157 2 2.5 2H6L8 4H13.5C14.3284 4 15 4.67157 15 5.5V12.5C15 13.3284 14.3284 14 13.5 14H2.5C1.67157 14 1 13.3284 1 12.5V3.5Z"/></svg>')!important;
      }
    }
    tab-group[collapsed] .tab-group-label-container {
      #tabbrowser-tabs[expanded] & {
      margin-right:0!important;
      margin-inline-end: var(--tab-margin-inline-inner, var(--tab-inner-inline-margin))!important;
      }
    }
    .tab-group-label-container {
        tab-group:not([collapsed])>&, tab-group[collapsed][hasactivetab]>& {
          #tabbrowser-tabs[expanded] & {
            padding-block-end: var(--group-first-tab-top-margin)!important;
        }
      }
    }

    @media (prefers-color-scheme: dark) {
        .tab-group-editor-swatches label {
            filter: saturate(1.2) brightness(0.6) contrast(1.4)!important;
        }
        @media -moz-pref("browser.nova.enabled") {
        .tab-group-label {
            --tab-group-background-color:color-mix( var(--tab-group-color), transparent 35%)!important;
            color: light-dark(var(--tab-group-color-pale), var(--tab-group-color-pale))!important;
            outline-color: color-mix( var(--tab-group-color) 70%, gold, transparent 10%)!important;
        }
        tab-group[collapsed] .tab-group-label {
          --tab-group-background-color:color-mix( var(--tab-group-color), transparent 40%)!important;
            outline-color: color-mix( var(--tab-group-color) 10%, silver 30%, transparent 10%)!important;
        }
      }
        @media not -moz-pref("browser.nova.enabled") {
        .tab-group-label {
            --tab-group-background-color:color-mix( var(--tab-group-color), transparent 35%)!important;
            color: light-dark(var(--tab-group-color-pale), var(--tab-group-color-pale))!important;
            background-color: color-mix( var(--tab-group-color), transparent 35%)!important;
            outline-color: color-mix( var(--tab-group-color) 70%, gold, transparent 10%)!important;
        }
        tab-group[collapsed] .tab-group-label {
            background-color: color-mix( var(--tab-group-color), transparent 40%)!important;
            outline-color: color-mix( var(--tab-group-color) 10%, silver 30%, transparent 10%)!important;
            filter: saturate(1) brightness(0.85) contrast(1)!important;
        }
      }
     }
    }
    }
    @media -moz-pref("treeTabs.style.customGroups",2){
    .tab-group-label{ #tabbrowser-tabs[expanded] & {
          border-radius: var(--tab-border-radius-forced)!important;
        }
      }
    }
    @media -moz-pref("treeTabs.style.customGroups",3){
    .tab-group-label{ #tabbrowser-tabs[expanded] & {
          align-self: unset!important;
          border-radius:var(--tab-border-radius-forced)!important;
          border: 1px solid light-dark(black,rgba(255,255,255,0.1))!important;
        }
      }
    }
    @media -moz-pref("treeTabs.style.customGroups",4){
    .tab-group-label{ #tabbrowser-tabs[expanded] & {
          align-self: unset!important;
          border-radius:0px!important;
        }
    }
    }
    @media -moz-pref("browser.nova.enabled"){
      @media -moz-pref("treeTabs.style.customGroups", 5){
        .tab-group-label{ #tabbrowser-tabs[expanded] & {
            line-height: calc( var(--tab-group-label-size) - 4px )!important;
            border-radius:6px!important;
            border-end-start-radius:4px!important;
            border: 1px solid light-dark( var(--tab-group-color),white)!important;
            tab-group:not([collapsed]) & {
              background-color:color-mix( in srgb, var(--tab-group-color) 70%, black)!important;
            }
            color:light-dark(black,white)!important;
            @media (prefers-color-scheme: light) {
              background-color:color-mix( in srgb, var(--tab-group-color) 10%, transparent)!important;
            }
          }
        }
      }
    }

    @media -moz-pref("treeTabs.style.groupTabCounter") {
      #tabbrowser-tabs[expanded]{
        .group-tab-counter{
          flex-shrink: 1;
          font-size: 13px;
          --f: calc( var(--tab-child-counter-size) + 2px - 11px);
          font-size: calc( 11px + var(--f)/1.5 )!important;
          max-height: 20px;
          text-wrap: nowrap;
        }
        .tab-group-label {
         margin-inline-end: 0px!important;
        }
        @media -moz-pref("treeTabs.style.customGroups", 0),
              -moz-pref("treeTabs.style.customGroups", 5)
        {
          .tab-group-label{
            overflow: clip;
            text-overflow: "...";
            border-bottom-right-radius: 0!important;
            border-top-right-radius: 0!important;
            display: block!important;
          }
          .tab-group-label-hover-highlight[pack="center"] {
            display:flex;
            flex-direction: row;
            justify-content: left !important;
          }
          .group-tab-counter:not([default-group-type]){
            display:none;
          }
          .group-tab-counter[default-group-type]{
              margin: auto 0;
              align-self: center;
              background-color: var(--tab-group-background-color);
              height: var(--tab-group-label-size);
              min-height: auto;
              color: var(--tab-group-text-color);
              margin-left: 0;
              max-height: unset;
              border-start-end-radius: calc(var(--tab-group-label-size) / 2);
              border-end-end-radius: calc(var(--tab-group-label-size) / 2);
              padding-right: 5px;
              line-height: var(--tab-group-label-size);
          }
          @media  -moz-pref("treeTabs.style.customGroups", 5)
          {
            .group-tab-counter[default-group-type]{
              tab-group:not([collapsed]) & {
                background-color:color-mix( in srgb, var(--tab-group-color) 70%, black)!important;
              }
              color:light-dark(black,white)!important;
            }
          }
          @media not -moz-pref("browser.nova.enabled"),
          -moz-pref("treeTabs.style.customGroups", 5)
          {
            .group-tab-counter[default-group-type]{
              box-sizing: border-box;
              background-color: var(--tab-group-color);
              border: 1px solid light-dark(var(--tab-group-color), var(--tab-group-color-pale));
              height:var(--tab-group-label-size)!important;
              border-left-width: 0!important;
              color: light-dark(var(--tab-group-color-pale), var(--tab-group-label-text-dark));
            }
            /* 153 */
            @media -moz-pref("treeTabs.browserVersion153"){
              .group-tab-counter[default-group-type]{
                background-color: light-dark(var(--tab-group-color), var(--tab-group-color-invert));
              }
            }

            @media not -moz-pref("treeTabs.style.customGroups", 5){
              tab-group[collapsed] .group-tab-counter[default-group-type]{
                background-color: var(--tab-group-color-invert);
                color: light-dark(var(--tab-group-color), var(--tab-group-color-pale));
              }
            }
            tab-group[collapsed] .group-tab-counter[default-group-type]{
              background-color: var(--tab-group-color-invert);
              @media -moz-pref("treeTabs.browserVersion153"){
               background-color: light-dark(var(--tab-group-color-pale), var(--tab-group-color));
              }
              color: light-dark(var(--tab-group-color), var(--tab-group-color-pale));
            }
            .tab-group-label{
              outline:none!important;
              border: 1px solid light-dark(var(--tab-group-color), var(--tab-group-color-pale))!important;
              border-right:none!important;
            }
            tab-group[collapsed] .tab-group-label{
              border-right:none!important;
              outline:none!important;
            }
          }
          @media -moz-pref("browser.nova.enabled")
          {
            .tab-group-label-hover-highlight:has(.tab-group-label:hover) 
            .group-tab-counter[default-group-type]{
              background-color: var(--tab-group-background-color-hover);
            }
            tab-group[collapsed] .tab-group-label-hover-highlight:hover 
            .group-tab-counter[default-group-type]{
              background-color: var(--tab-group-background-color-hover);
            }
            tab-group[previewpanelactive]
            .group-tab-counter[default-group-type]{
              background-color: var(--tab-group-background-color-hover);
            }
            @media -moz-pref("treeTabs.style.customGroups",5){
              .group-tab-counter[default-group-type]{
                line-height: calc( var(--tab-group-label-size) - 4px ) !important;
                @media (prefers-color-scheme: light) {
                  background-color:color-mix( in srgb, var(--tab-group-color) 10%, transparent)!important;
                }
                @media -moz-pref("treeTabs.browserVersion153"){
                  background-color: var(--tab-group-background-color);
                  color: light-dark(black,white) !important;
                }
              }
              tab-group[collapsed]:not([previewpanelactive]) .group-tab-counter[default-group-type]{
                background-color: var(--tab-group-background-color);
                @media not -moz-pref("treeTabs.style.customGroups", 5){
                  color: light-dark(var(--tab-group-color), var(--tab-group-color-pale));
                }
              }
              tab-group[previewpanelactive]
              .group-tab-counter[default-group-type]{
                background-color:var(--tab-group-background-color-hover);
              }
            }
          }
        }
        @media -moz-pref("treeTabs.style.customGroups",1),
          -moz-pref("treeTabs.style.customGroups",2),
          -moz-pref("treeTabs.style.customGroups",3),
          -moz-pref("treeTabs.style.customGroups",4){
          .tab-group-label {
            display: inline-block !important;
            padding-right: 35px!important;
          }
          .group-tab-counter[default-group-type]{
            display:none!important;
          }
          .group-tab-counter{
            position:absolute;
            right:0;
            top:0;
            margin-top:0;
            --margin-left: calc( var(--tab-padding-inline, var(--tab-inline-padding)) - var(--tab-margin-inline-inner, var(--tab-inner-inline-margin))); 
            margin-right: var( --margin-left, 6px);
            margin-left: auto;
          }
        }
      }
      #tabbrowser-tabs:not([expanded]){
        .group-tab-counter{
          display:none!important;
        }
      }
    }
    @media not -moz-pref("treeTabs.style.groupTabCounter") {
      .group-tab-counter{
        display:none!important;
      }
    }
    /*******Tab Groups End ***********/

    .popup-main-panel{
      max-width: var(--menuitem-max-width);
    }
    @media not -moz-pref("treeTabs.style.twistyStyle",3) {
      .tab-child-count,.tab-child-count2 {
         --p: 0px!important;
      }
      .tab-child-count:before {
          content: "(";
          display: inline;
      }
      .tab-child-count:after {
          content: ")"!important;
          display: inline;
      }
    }
    .tab-child-count2:before {
        content: "(";
        display: inline;
    }
    .tab-child-count2:after {
        content: ")"!important;
        display: inline;
    }
    #tabbrowser-tabs[orient="vertical"][expanded]{
      tab[twisted-root]:not(:hover) .tab-icon-image {
          opacity: 0.95;
      }
      tab:not([hidden-child], [tabPanel-hidden]) .tab-child-count {
          --f: calc( var(--tab-child-counter-size) + 2px - 11px);
          --p: 3px;
          font-size: calc( 8px + var(--f))!important;
          margin-left: calc( 11px + var(--f)/2 + var(--p))!important;
          margin-top: calc( var(--tab-height)/3 - 1px - var(--f))!important;
      }
    }
    @media -moz-pref("treeTabs.style.twistyStyle",1),
    -moz-pref("treeTabs.style.twistyStyle",2) {
      .tab-child-count2 {
          --f: calc( var(--tab-child-counter-size) + 2px - 11px);
          font-size: calc( 11px + var(--f)/1.5 )!important;
      }
    }
    tab:not([hidden-child],[tabPanel-hidden]) .tab-child-count{
      margin-left: -12px !important;
      margin-top: 7px;
      position: absolute;
    }
    #tabbrowser-tabs[orient="vertical"]:not([expanded]){
     tab:not([hidden-child],[tabPanel-hidden]) .tab-child-count{
        font-size: 10px;
        padding-bottom:0!important;
      }
    }
    tab[tabPanel-hidden] .tab-child-count,
    tab[hidden-child] .tab-child-count{
      display:none!important;
    }
    tab:not([hidden-child],[tabPanel-hidden]) .tab-child-count2{
      padding-bottom:unset;
    }
    #tabbrowser-tabs[orient="vertical"]:not([expanded]){
     tab .tab-child-count2{
        display:none;
      }
    }
    #tabbrowser-tabs[orient="vertical"][expanded]
    tab:not([tab-note],[selected]):hover .tab-child-count2{
      display:none;
    }
    tab[tabPanel-hidden] .tab-child-count2,
    tab[hidden-child] .tab-child-count2{
      display:none!important;
    }
    #tabbrowser-tabs[orient="vertical"][expanded]
    .tab-child-count{
      display:none;
    }
    tab-split-view-wrapper tab{
       .tab-child-count2{
        display:none!important;
      }
       .tab-child-count{
        display:block!important;
      }
    }
    tab:not([hidden-child],[tabPanel-hidden])[nestTab] .tab-child-count{
      margin-left: 12px !important;
      margin-top: 7px;
    }
    #tabbrowser-tabs[orient="vertical"]:not([expanded])
      tab:not([hidden-child],[tabPanel-hidden]) .tab-child-count{
        --p:3px;
        margin-left:calc( 12px + var(--p))!important;
        margin-top: 7px;
    }

    @media -moz-pref("treeTabs.style.twistyStyle",0),
    -moz-pref("treeTabs.style.twistyStyle",3) {
      .tab-child-count2{
        font-size:0;
        right:0;
        position: absolute!important;
      }
      .tab-child-count2::before{
        --p: 31px;
        display:none!important;
        content: url("chrome://global/skin/icons/resizer.svg")!important;
        transform: scaleX(1.4) scaleY(1)!important;
        transform: scaleX(1.3) scaleY(0.9)!important;
        -moz-context-properties: fill, stroke!important;
        min-width: fit-content!important;
        min-height: 20px!important;
        display: block!important;
        margin-top: -1px!important;
        margin-left: calc( ( - 1 * var(--tab-margin-inline-inner, var(--tab-inner-inline-margin)) ) - 18px )!important;
        fill: black!important;
        background: transparent!important;
        position: absolute!important;
      }
      @media (prefers-color-scheme: dark) {
        .tab-child-count2::before{
          filter:invert(1);
        }
      }
      #tabbrowser-tabs[orient="vertical"][expanded]
      tab:not([tab-note],[selected]):hover .tab-child-count2{
        display:inline-block!important;
      }
      tab:not([hidden-child],[tabPanel-hidden]) .tab-child-count{
        display:inline-block!important;
        margin-left:  margin-left: calc( 11px + var(--f)/2 + var(--p))!important;
        margin-top: 7px;
      }
    }

    @media -moz-pref("treeTabs.style.twistyStyle",2) {
       tab-split-view-wrapper tab:not([hidden-child],[tabPanel-hidden]) .tab-child-count{
        display:inline-block!important;
        margin-left: 12px !important;
        margin-top: 7px;
      }
    }

    @media not -moz-pref("treeTabs.style.collapsedChildrenCounter") {
      @media -moz-pref("treeTabs.style.twistyStyle",1),
      -moz-pref("treeTabs.style.twistyStyle",2) {
        .tab-child-count2{
            opacity:0;
            display:none!important;
        }
      }
     .tab-child-count{
      opacity:0;
        display:none!important;
      }
    }

    .tab-preview-item{
      max-width:37em;
      -moz-context-properties: fill, stroke;
      fill: currentColor;
    }
    
    /* Global Tabs indicator */
    .tabbrowser-tab[global-pinned] .tab-background {
      position: relative !important;
      overflow: hidden !important;
    }
    .tabbrowser-tab[global-pinned] .tab-background::after {
      content: "";
      display: block;
      position: absolute;
      top: -1px; 
      right:-2px; 
      --ind-size: 18px; 
      width: var(--ind-size); 
      height:  var(--ind-size);  
      background: radial-gradient(
        circle at 100% 0%, 
        rgba(255, 215, 0, 1) 0%,
        rgba(55, 165, 0, 1) 90%,  
        rgba(255, 140, 220, 1) 100% 
      ) !important;
      /*clip-path: polygon(100% 0, 0 0, 100% 100%);*/
      clip-path: path('M 16 0 L 0 0 Q 12 6 16 15 Z');
      transform-origin: top right !important;
      pointer-events: none !important; 
      --enlarge-scale:calc(  0.8 + ( var(--tab-border-radius-forced) ) / ( 4 * 24px)  );
      transform: scale(var(--enlarge-scale));
      opacity: 0.7; 
      backdrop-filter: blur(5px);
      transition: opacity 0.3s ease, transform 0.3s ease;
    }
    #tabbrowser-tabs[expanded] .tabbrowser-tab[global-pinned] .tab-background::after{
      --enlarge-scale:calc(  1 + ( var(--tab-border-radius-forced) ) / ( 4 * 24px)  );
    }
    #tabbrowser-tabs[expanded] .tabbrowser-tab[global-pinned] .tab-background::after{
      ---enlarge-scale:calc(  1 + ( var(--tab-border-radius-forced) ) / ( 4 * 24px)  );
    }
    .tabbrowser-tab[global-pinned]:hover .tab-background::after {
      opacity: 1 ;
      transform: scale(calc( var(--enlarge-scale) + 0.14)); /* Grows slightly to catch the eye */
    }
    @container (max-width: 50px) {
      .tabbrowser-tab[global-pinned] .tab-background::after {
        --enlarge-scale:calc(  0.8 + ( var(--tab-border-radius-forced) ) / ( 4 * 24px)  );
      }
    }
    .tabbrowser-tab[global-pinned][selected] .tab-background::after {
      right:-4px; 
      opacity: 0.9;
    }

    /*Styling*/
    #vertical-tabs tab .tab-background {
        border-radius: var(--tab-border-radius-forced)!important;
    }

    @media -moz-pref("treeTabs.style.customText") {

      @media (prefers-color-scheme: dark) {
        .tab-label[selected] {
            color: white;
        }
        .tab-label:not([selected]) {
            color: color-mix( in srgb, var(--identity-icon-color, rgba(150, 140, 170)) 10%, rgb(230, 230, 230, 0.97));
        }
      }
      .tab-content:not([selected]) {
          filter: brightness(0.98) contrast(0.9);
          opacity: 0.98;
      }
    }

    #tabbrowser-arrowscrollbox[orient="vertical"] tab-split-view-wrapper:has([selected]) {
        outline: 0 solid;
        outline-color: rgba(120, 50, 50, 1);
        background: transparent!important;
    }
    #tabbrowser-tabs tab-split-view-wrapper {
      &:not([hasactivetab]) {
        &:hover{
        background: transparent!important;
        }
      }
    }

    /*Custom tab color set by context menu*/
    #vertical-tabs{
      tab[customColorPreview]:not([hidden-child],[tabPanel-hidden]) .tab-background,
      tab[customColor]:not([selected],[hidden-child],[tabPanel-hidden]) .tab-background {
        background-color:var(--custom-background-color)!important;
      }
      tab[customTextColor]:not([selected]) ,  tab[customTextColor][customColorPreview]{ 
        .tab-label,.tab-text {
          color: var(--custom-text-color, inherit) !important;
        }
      }
    }
    tab[customColor]:not([customTextColor]) .tab-text{
      color: light-dark(var(--tab-group-color-pale, var(--tab-group-gray-text-invert)), var(--tab-group-color-pale, var(--tab-group-gray-text-invert))) !important;
    }
    @media -moz-pref("treeTabs.style.customBackground") {
      @media (prefers-color-scheme: dark) {
        #vertical-tabs tab:not([selected],[multiselected],[hidden-child],[tabPanel-hidden],[nestTab],[customColor]) .tab-background {
          --bg-var1:  color-mix(in srgb, var(--tree-domain-color) 5%, color-mix(in srgb, var(--tree-domain-color) ${customColorIntensityAuto}%, rgba(70, 70, 70, 0.1)));
          // --bg-var1: color-mix(in srgb, var(--tree-domain-color) ${customColorIntensity}%, rgba(100, 100, 100, 0.005));
          @media -moz-pref("treeTabs.style.colorPerUsercontextId") {
            --bg-var2: color-mix(in srgb,  color-mix( in srgb,  var(--identity-icon-color) 60%, black ) ${customColorIntensityLight}%, rgba(100, 100, 100, 0.005));
          }
          @media -moz-pref("treeTabs.style.colorAutoPerDomain") {
            --bg-var3:  color-mix(in srgb, var(--tree-auto-domain-color) ${customColorIntensityAuto}%, rgba(70, 70, 70, 0.1));
            // --bg-var3:  color-mix(in srgb, color-mix( in srgb,  var(--tree-auto-domain-color) 60%, black ) 5%, color-mix(in srgb, var(--tree-auto-domain-color) ${customColorIntensity}%, rgba(70, 70, 70, 0.1)));
          }
          --bg-var4: color-mix(in srgb,  color-mix( in srgb,  currentColor 40%, black ) 18%, rgba(100, 100, 100, 0.005));
          background-color: var( --bg-var1, var(--bg-var2 , var(--bg-var3, var(--bg-var4))))!important;
          border: 1px solid rgba(55, 55, 55, 0.3);
          border-color: color-mix( in srgb, color-mix( in srgb, var( --tree-domain-border-color, var(--tree-domain-color, var(--identity-icon-color, rgba(140, 120, 140)))) 15%, rgba(200, 200, 200, 0)) 90%, color-mix(in srgb, silver 15%, transparent))!important;
          backdrop-filter: blur(5px);
        }
        @media -moz-pref("treeTabs.style.contextLineStyle",0){
          #vertical-tabs tab:not([selected],[hidden-child],[tabPanel-hidden]) .tab-background {
            backdrop-filter: blur(5px);
          }
        }
        #vertical-tabs tab[selected]:not([multiselected]) .tab-background {
          opacity: 0.8;
        }
        #vertical-tabs tab[selected]:not([multiselected]) .tab-background {
          opacity: 0.8;
        }
        @media -moz-pref("treeTabs.style.customSelectedTabStyle") {
          #vertical-tabs tab[selected]:not([multiselected],[customColorPreview]) .tab-background {
            outline: none!important;
            border: 2px solid transparent!important;
            --bg-var0: color-mix(in srgb, var(--custom-background-color) ${customColorIntensity}%, rgba(2, 2, 2, 0.95));
            --bg-var1: color-mix(in srgb, var(--tree-domain-color) ${customColorIntensity}%, rgba(2, 2, 2, 0.95));
            --bg-var2: color-mix(in srgb,  color-mix( in srgb,  var(--identity-icon-color) 40%, rgb(20, 20, 20) ) ${customColorIntensity}%, rgba(2, 2, 2, 0.95));
            --bg-var3: color-mix(in srgb,  color-mix( in srgb,  rgba(130, 120, 140) 40%, rgb(20, 20, 20) ) 33%, rgba(2, 2, 2, 0.95));
            --border-var1: color-mix( in srgb, color-mix( in srgb, var(--tree-domain-border-color) 90%, rgba(240, 240, 240, 0.3)) ${customColorIntensityBorder}%, color-mix(in srgb, silver 70%, transparent)) 50%, color-mix( in srgb, color-mix( in srgb,  var(--tree-domain-border-color) 90%, rgba(240, 240, 240, 1)) ${customColorIntensityBorder}%, color-mix(in srgb, gold 60%, transparent));          
            --border-var2: color-mix( in srgb, color-mix( in srgb, var(--identity-icon-color) 90%, rgba(240, 240, 240, 0.3)) ${customColorIntensityBorder}%, color-mix(in srgb, silver 70%, transparent)) 50%, color-mix( in srgb, color-mix( in srgb,  var(--identity-icon-color) 90%, rgba(240, 240, 240, 1)) ${customColorIntensityBorder}%, color-mix(in srgb, gold 60%, transparent));
            --border-var3: color-mix( in srgb, color-mix( in srgb, rgba(255, 180, 240) 70%, rgba(240, 240, 240, 0.3)) 40%, color-mix(in srgb, silver 70%, transparent)) 50%, color-mix( in srgb, color-mix( in srgb,  rgba(255, 180, 240) 70%, rgba(240, 240, 240, 1)) 60%, color-mix(in srgb, gold 60%, transparent));
            background: linear-gradient( var(--bg-var0 , var(--bg-var1, var(--bg-var2 , var(--bg-var3))))) padding-box, linear-gradient(96deg, var(--border-var1 ,var(--border-var2 ,var(--border-var3)))) border-box!important;
          }
        }
        #tabbrowser-arrowscrollbox[orient="vertical"] tab-split-view-wrapper:has([selected]) .tab-background:not([selected]) {
          background: transparent!important;
          border: none!important;
        }
      }

      @media (prefers-color-scheme: light) {
        #vertical-tabs tab:not([selected],[multiselected],[hidden-child],[tabPanel-hidden],[nestTab],[customColor]) .tab-background {
          --bg-var1:  color-mix(in srgb, var(--tree-domain-color) ${customColorIntensityLight}%, rgba(232, 232, 232, 0.01));
          @media -moz-pref("treeTabs.style.colorPerUsercontextId") {
            --bg-var2: color-mix(in srgb,  color-mix( in srgb,  var(--identity-icon-color) 70%, white ) ${customColorIntensityLight}%, rgba(250, 250, 250, 0.005));
          }
          @media -moz-pref("treeTabs.style.colorAutoPerDomain") {
            --bg-var3:  color-mix(in srgb, var(--tree-auto-domain-color) ${customColorIntensityLight}%, rgba(232, 232, 232, 0.01));
          }
          --bg-var4: color-mix(in srgb,  color-mix( in srgb,  currentColor 40%, white ) 4%, rgba(250, 250, 250, 0.005));
          background-color: var( --bg-var1, var(--bg-var2 , var(--bg-var3, var(--bg-var4))))!important;
          backdrop-filter: blur(5px);
          border: 1px solid rgba(55, 55, 55, 0.3);
          border-color: color-mix( in srgb, color-mix( in srgb, var( --tree-domain-border-color, var(--tree-domain-color, var(--identity-icon-color, rgba(20, 20, 20)))) 15%, rgba(200, 200, 200, 0)) 20%, color-mix(in srgb, silver 45%, transparent))!important;
          opacity: 1;
          filter: saturate(1) brightness(1);
        }
        #vertical-tabs tab[selected]:not([multiselected]) .tab-background {
          backdrop-filter: blur(5px);
          opacity: 0.8;
        }
        @media -moz-pref("treeTabs.style.customSelectedTabStyle") {
          #vertical-tabs tab[selected]:not([multiselected],[customColor]) .tab-background {
            outline: none!important;
            border: 1px solid transparent!important;
            --bg-var0: color-mix(in srgb, var(--custom-background-color)  3%, var(--tab-background-color-selected ,white));
            --bg-var1: color-mix(in srgb, var(--tree-domain-color) 3%, var(--tab-background-color-selected ,white) );
            --bg-var2: color-mix(in srgb,  color-mix( in srgb,  var(--identity-icon-color) 40%, rgb(220, 220, 220) ) 3%, var(--tab-background-color-selected ,white));
            --bg-var3: var(--tab-background-color-selected ,white);
            --border-var1: color-mix( in srgb, var(--tree-domain-border-color) ${customColorIntensityBorder}%, color-mix(in srgb, silver 70%, transparent)) 50%, color-mix( in srgb, var(--tree-domain-border-color) ${customColorIntensityBorder}%, color-mix(in srgb, gold 60%, transparent));          
            --border-var2: color-mix( in srgb, var(--identity-icon-color) 75%,  rgb(0,0,0)) 50%, color-mix( in srgb, var(--identity-icon-color)  80%, rgb(100,100,100));
            --border-var3: color-mix(  rgba(50, 50, 50) 40%, color-mix(in srgb, silver 90%, transparent)) 50%, color-mix( rgba(70, 70, 70) 50%, color-mix(in srgb, gold 90%, transparent));
            background: linear-gradient( var(--bg-var0 , var(--bg-var1, var(--bg-var2 , var(--bg-var3))))) padding-box, linear-gradient(96deg, var(--border-var1 ,var(--border-var2 ,var(--border-var3)))) border-box!important;

          }
        }
        #tabbrowser-arrowscrollbox[orient="vertical"] tab-split-view-wrapper:has([selected]) {
          outline: 1px solid;
          outline-color: rgba(120, 50, 50, 0.7);
          background: color-mix( in srgb, rgba(255, 255, 255) 50%, transparent);
        }
      }
    }

    .tab-icon-image {
      #tabbrowser-tabs[orient="vertical"][expanded] tab:not([twisted-root],[nestTab]) &:not([pinned]) {
        margin-inline-start: var(--tab-icon-start);
      }
    }

    /*Container line style*/
    #vertical-tabs{
      @media (not -moz-pref("treeTabs.style.contextLineStyle",0)) and
    (not -moz-pref("treeTabs.style.contextLineStyle",2)) and
    (not -moz-pref("treeTabs.style.contextLineStyle",3))
       {
        .tab-context-line{
          display: none!important;
        }
      }
      @media -moz-pref("treeTabs.style.contextLineStyle",2),
      -moz-pref("treeTabs.style.contextLineStyle",3){
        .tabbrowser-tab[usercontextid] > .tab-stack > .tab-background > .tab-context-line {
          background-color: var(--identity-icon-color)!important;
          border-radius: var(--border-radius-xsmall)!important;
          position: relative!important;
          mask-image:none!important;
          height: auto!important;
          width: 2px!important;
          margin: calc(8px / 2) 0!important;
          position: static!important;
          }
          .tab-background {
              flex-direction: row-reverse!important;
          }
      }
      @media -moz-pref("treeTabs.style.contextLineStyle",2){
        .tabbrowser-tab[usercontextid] > .tab-stack > .tab-background {
            flex-direction: row!important;
        }
      }
      @media -moz-pref("treeTabs.style.contextLineStyle",4){
        .tabbrowser-tab:not([tabPanel-hidden],[hidden-child],[pinned]) .tab-background {
          border: 2.5px solid color-mix( in srgb, var( --tree-domain-color, var(--identity-tab-color, light-dark(rgb(190, 190, 190), rgb(90, 90, 90)))) 40%, light-dark(rgba(0, 0, 0, 0.1 ), rgba(0, 0, 0, 0.5)) ) !important;
        }
        .tabbrowser-tab[usercontextid]:not([tabPanel-hidden],[hidden-child],[pinned]) > .tab-stack > .tab-background {
          border-left: calc( var(--tab-icon-start) + 27px ) solid color-mix(in srgb, var( --tree-domain-color, var( --identity-icon-color, light-dark(rgb(190, 190, 190), rgba(120, 120, 120, 0.5)))) 60%, light-dark(rgb(190, 190, 190,0.2), rgba(0, 0, 0, 0.5))) !important;
        }
        @media -moz-pref("treeTabs.style.customSelectedTabStyle") {
          tab[selected]:not([multiselected]) .tab-background {
            background: color-mix(in srgb, var( --tree-domain-color, var( --identity-icon-color, light-dark(rgb(190, 190, 190), rgba(200, 200, 200, 1)))) 30%, light-dark(rgba(0, 0, 0, 0.1 ), rgba(0, 0, 0, 0.5))) !important;
            border: 2.5px solid color-mix( in srgb, var( --tree-domain-color, var(--identity-tab-color, light-dark(rgb(190, 190, 190), rgba(120, 120, 120, 1)))) 60%, light-dark(rgba(0, 0, 0, 0.1 ), rgba(0, 0, 0, 0.3)) ) !important;
            border-left: calc( var(--tab-icon-start) + 27px ) solid color-mix(in srgb, var( --tree-domain-color, var( --identity-icon-color, light-dark(rgb(190, 190, 190), rgba(120, 120, 120, 0.4)))) 70%, rgba(0, 0, 0, 0.5)) !important;
          }
        }
      }
      @media -moz-pref("treeTabs.style.contextLineStyle",5){
        .tabbrowser-tab[usercontextid]:not([tabPanel-hidden],[hidden-child],[pinned]) > .tab-stack > .tab-background {
          border: 2.5px solid color-mix( in srgb, var(--identity-tab-color, light-dark(rgb(190, 190, 190), rgb(70, 70, 70))) 45%, rgba(0, 0, 0, .5)) !important;
        }
        @media -moz-pref("treeTabs.style.customSelectedTabStyle") {
          tab[selected]:not([multiselected]) .tab-background {
              background: color-mix(in srgb, var( --tree-domain-color, var( --identity-icon-color, light-dark(rgb(190, 190, 190), rgba(200, 200, 200, 1)))) 45%, light-dark(rgb(190, 190, 190,0.2), rgba(0, 0, 0, 0.5))) !important;
          }
        }
      }
      @media -moz-pref("treeTabs.style.contextLineStyle",4),
      -moz-pref("treeTabs.style.contextLineStyle",5),
      -moz-pref("treeTabs.style.contextLineStyle",6),
      -moz-pref("treeTabs.style.contextLineStyle",7),
      -moz-pref("treeTabs.style.contextLineStyle",8){
        #pinned-tabs-container .tabbrowser-tab[usercontextid]:not([tabPanel-hidden],[hidden-child]) > .tab-stack > .tab-background {
          border: 1px solid color-mix( in srgb, var(--identity-tab-color, light-dark(rgb(190, 190, 190), rgb(70, 70, 70))) 45%, rgba(0, 0, 0, .5)) !important;
        }
      }
      @media -moz-pref("treeTabs.style.contextLineStyle",6){
        .tabbrowser-tab[usercontextid]:not([tabPanel-hidden],[hidden-child],[pinned]) > .tab-stack > .tab-background {
          border-left: 3px solid color-mix(in srgb, var( --tree-domain-color, var( --identity-icon-color, light-dark(rgb(190, 190, 190), rgba(120, 120, 120, 0.5)))) 80%, rgba(0, 0, 0, 0.5)) !important;
        }
      }
      @media -moz-pref("treeTabs.style.contextLineStyle",7){
        .tabbrowser-tab[usercontextid]:not([tabPanel-hidden],[hidden-child],[pinned]) > .tab-stack > .tab-background {
          border-right: 3px solid color-mix(in srgb, var( --tree-domain-color, var( --identity-icon-color, light-dark(rgb(190, 190, 190), rgba(120, 120, 120, 0.5)))) 80%, rgba(0, 0, 0, 0.5)) !important;
        }
      }
      @media -moz-pref("treeTabs.style.contextLineStyle",8){
        .tabbrowser-tab[usercontextid]:not([tabPanel-hidden],[hidden-child],[pinned]) > .tab-stack > .tab-background {
          border-inline: 3px solid color-mix(in srgb, var( --tree-domain-color, var( --identity-icon-color, light-dark(rgb(190, 190, 190), rgba(120, 120, 120, 0.5)))) 80%, rgba(0, 0, 0, 0.5)) !important;
        }
      }
    }

    /*Media play/pause control inside tab */
    .tab-media-button {
        -moz-context-properties: fill;
        fill: currentColor;
        border: none !important;
        cursor: pointer;
        width: 16px;
        height: 16px;
        max-height: var(--tab-height);
        background-color: transparent;
        background-repeat: no-repeat;
        background-position: center;
        -moz-context-properties: fill, stroke !important;
        fill: light-dark(black, white);
        border-radius: 30px;
        margin-right: 4px;
        margin-left: -2.5px;
        align-self: center;
        display: none;
        #sidebar-container[sidebar-launcher-expanded] tab[mediaPlaying="playingChild"] & {
            display: flex;
            background-image: url("chrome://global/skin/media/pause-fill.svg"), url("resource://content-accessible/media/pause-fill.svg");
        }
        tab[mediaPlaying="playing"] & {
            display: flex;
           background-image: url("chrome://global/skin/media/pause-fill.svg"), url("resource://content-accessible/media/pause-fill.svg");
        }
        #sidebar-container[sidebar-launcher-expanded] tab[mediaPlaying="paused"] & {
            display: flex;
            background-image: url("chrome://global/skin/media/play-fill.svg"), url("resource://content-accessible/media/play-fill.svg");

        }
        tab:is([muted], [soundplaying]) & {
            margin-left: 3px;
            margin-right: 0px;
        }
    }
    #tabbrowser-tabs[orient="vertical"]:not([expanded]){
      .tab-media-button {
        display:none!important;
      }
    }
    /*Styles unloaded tab from previous Session */  
    @media -moz-pref("treeTabs.style.fadeSessionRestoredTabs") {
      tab[pending]:not([nestTab],[pinned]) {
        opacity: 0.8!important;
        font-style: italic!important;
      }
      tab[pending]:not([nestTab],[pinned]) .tab-icon-image {
        opacity: 1!important;
        filter: grayscale(0.3) brightness(0.8)!important;
      }
    }
    /* Adds margin when tab-scrollbox is overflow */
    #tabbrowser-arrowscrollbox[orient="vertical"] {
      & > #tabbrowser-arrowscrollbox-periphery {
        margin-bottom: 70px!important;
      }
    }
    /*Nest tabs context menu*/
    #tabContextMenu[nestTab] > * {
      display:none!important;
    }
    #rename-nest-contextmenu,
    #setIcon-nest-contextmenu,
    #setColor-nest-contextmenu{
      display:none!important;
    }
    #tabContextMenu[nestTab] {
    #rename-nest-contextmenu,
    #setIcon-nest-contextmenu,
    #setColor-nest-contextmenu,
    #context_openANewTab, #context_moveTabToNewGroup, #context_moveTabToGroup, #moveTopanel-tab-submenu,
       #context_moveTabOptions, #context_closeTabOptions, #rename-nest-contextmenu, #setIcon-nest-contextmenu
       , #setColor-nest-contextmenu{
        display:flex!important;
       }
  }
       
    /*Set icon popup*/
    #icon-selector-popup{
      padding:15px;
      min-width: 370px;
      max-width: 370px;
      max-height:unset;
    }
    #icon-selector-popup{
      label[class="iconSetPopup-title"]{
        font-weight: 600;
        font-size: 1.4em;
        display: block;
        align-self: center;
      }
      .color-target-toggle {
        display: flex;
        gap: 8px;
        justify-content: center;
        margin: 10px 0 6px;
        width: 100%;
      }
      .color-target-toggle[hidden] {
        display: none !important;
      }
      .color-target-toggle button{
         appearance: none !important;
         min-width: 100px;
         min-height: 28px;
         border-radius: 6px;
         border: 1px solid transparent;
         background-color: color-mix(
           in srgb,
           var(--button-background-color-active) 25%,
           transparent
         ) !important;
         cursor: pointer;
       }
       .color-target-toggle button:hover {
         background-color: color-mix(
           in srgb,
           var(--button-background-color-active) 40%,
           transparent
         ) !important;
       }
       .color-target-toggle button[checked] {
         outline: 2px solid var(--focus-outline-color, #0a84ff);
         outline-offset: 2px;
         background-color: var(--arrowpanel-dimmed, rgba(0, 0, 0, 0.08)) !important;
         border-color: transparent!important;
       }
       .icon-grid{
         display: flex;
         overflow-y: auto;
         padding-block: 10px;
         flex-direction: row;
         flex-wrap: wrap;
         gap: 9px;
         width: 100%;
         justify-content: center;
       }
       .icon-selector{
         max-width: 30px;
         max-height: 30px;
         padding: 2px;
         justify-content:center;
         border-radius: 8px;
         -moz-context-properties: fill, stroke;
         fill: transparent;
         stroke: currentColor;
         appearance: unset!important;
         background-color: color-mix(in srgb, var(--button-background-color-active) 25%, transparent)!important;
       }
       .icon-selector image{
         max-width: 26px;
         max-height: 26px;
       }
       .color-section{
         display: flex;
         flex-direction: column;
         gap: 10px;
         margin-top: 12px;
         padding-top: 12px;
         border-top: 1px solid var(--panel-separator-color, rgba(128,128,128,0.3));
         width: 100%;
       }
       .presets-row{
         display: flex;
         flex-wrap: wrap;
         gap: 6px;
         justify-content: center;
       }
       .color-swatch{
         width: 22px;
         height: 22px;
         border-radius: 50%;
         border: 2px solid transparent;
         cursor: pointer;
         box-sizing: border-box;
       }
       .hsl-label{
         line-height: 8px;
         margin: 0 0 0 5px!important;
         font-size: 1.2em;
       }
       input[class="hsl-slider"]{
         width: 100%;
         height: 16px;
         appearance: none;
         border-radius: 8px;
         outline: none;
         cursor: pointer;
       }
       .preview-row{
         display: flex;
         align-items: center;
         justify-content: center;
         gap: 10px;
         margin-top: 4px;
       }
       .preview-swatch{
         width: 28px;
         height: 28px;
         border-radius: 6px;
         border: 1px solid var(--border-color, #888);
       }
       .icon-selector-buttons {
         display: flex;
         flex-direction: row;
         gap: 8px;
         margin-top: 10px;
         padding: 8px 0 12px;
         width: 100%;
         justify-content:center;
       }
       .icon-selector-action-btn {
         min-width: 90px!important;
         min-height: 30px;
         flex: 1 1 0;
         max-width: 80%!important;
       }
    }
    @media not -moz-pref("browser.toolbars.bookmarks.visibility","never"){
      @media -moz-pref("treeTabs.style.bookmarksToolbarReposition") {
        :root{
          --extra-margin: 4px;
          --urlbar-height-plus: ${perToolbarHeight}px;
        }
        :root[uidensity="compact"] {
          --extra-margin: 0px;
        }
        :root[uidensity="touch"] {
          --extra-margin: 8px;
        }
        :root:has(#tabbrowser-tabs[orient="vertical"]):not(:has(#notifications-toolbar notification-message)){
          body:has(#PersonalToolbar:not([collapsed])){
            #navigator-toolbox{
              z-index: 3!important;
            }
            #PersonalToolbar {
              transition:all 0s;
              position:absolute!important;
              max-width:calc( 100% - var(--sidebar-width))!important;
              margin-top:calc( 36px + var(--extra-margin)   )!important;
            }
            #PlacesChevron{
              margin-block:0!important;
            }
            #browser > *:not(#sidebar-container,#sidebar-launcher-splitter){
              margin-top:  var(--urlbar-height-plus) !important;
            }
          }

          body:has(#toolbar-menubar[autohide]:not([inactive="true"])):has(#PersonalToolbar:not([collapsed])){
            #PersonalToolbar {
              margin-top: calc( 74px + var(--extra-margin)/2 + 4px ) !important;
            }
            #browser > *:not(#sidebar-container,#sidebar-launcher-splitter){
              margin-top: calc( 23px + var(--extra-margin)/2 + 4px )!important;
            }
          }
          body:has(#toolbar-menubar:not([inactive="true"],[autohide])):has(#PersonalToolbar:not([collapsed])){
            #PersonalToolbar {
              margin-top: calc( 62px + var(--extra-margin)) !important;
            }
            #browser > *:not(#sidebar-container,#sidebar-launcher-splitter){
              margin-top: calc( 10px + var(--urlbar-height-plus))!important;
            }
          }
          body:has(#sidebar-container[sidebar-positionend])  
          #PersonalToolbar {
            margin-right: var(--sidebar-width, 0px) !important;
          }
          body:has(#sidebar-container:not([sidebar-positionend]))  
          #PersonalToolbar {
            margin-left: var(--sidebar-width, 0px) !important;
          }
        }
      }
    }
    ` + extraStyle;
    let styleURI = makeURI(
      `data:text/css;charset=UTF=8,${encodeURIComponent(customCSS)}`
    );

    if (!styleSvc.sheetRegistered(styleURI, styleSvc.AGENT_SHEET)) {
      styleSvc.loadAndRegisterSheet(styleURI, styleSvc.AGENT_SHEET);
    }
    return [styleURI, styleSvc.AGENT_SHEET];
  }
})()
/***  End segment ***/
