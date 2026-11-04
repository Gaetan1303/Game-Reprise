/*
 * Turn-based dungeon orchestration for the SugarCube story.
 *
 * The story passages still own presentation and combat resolution.  This
 * module owns only the lifecycle of a raid so that new mechanics have one
 * safe, persisted place to hook into.
 */
(function (root, factory) {
    var api = factory(root);
    if (typeof module === "object" && module.exports) {
        module.exports = api;
    }
    root.DungeonEngine = api;
}(typeof window !== "undefined" ? window : globalThis, function (root) {
    "use strict";

    var VERSION = 1;
    var STATES = Object.freeze({
        IDLE: "idle",
        PREPARING: "preparing",
        ENTRANCE: "entrance",
        RESOLVING_ROOM: "resolving-room",
        BETWEEN_ROOMS: "between-rooms",
        COMPLETE: "complete",
        ABORTED: "aborted"
    });
    var EVENTS = Object.freeze({
        BEGIN: "begin",
        ENTER: "enter",
        START_ROOM: "start-room",
        RESOLVE_ROOM: "resolve-room",
        COMPLETE: "complete",
        ABORT: "abort"
    });
    var TRANSITIONS = {};

    TRANSITIONS[STATES.IDLE] = { begin: STATES.PREPARING };
    TRANSITIONS[STATES.PREPARING] = { enter: STATES.ENTRANCE, abort: STATES.ABORTED };
    TRANSITIONS[STATES.ENTRANCE] = { "start-room": STATES.RESOLVING_ROOM, complete: STATES.COMPLETE, abort: STATES.ABORTED };
    TRANSITIONS[STATES.RESOLVING_ROOM] = { "resolve-room": STATES.BETWEEN_ROOMS, abort: STATES.ABORTED };
    TRANSITIONS[STATES.BETWEEN_ROOMS] = { "start-room": STATES.RESOLVING_ROOM, complete: STATES.COMPLETE, abort: STATES.ABORTED };
    TRANSITIONS[STATES.COMPLETE] = { begin: STATES.PREPARING };
    TRANSITIONS[STATES.ABORTED] = { begin: STATES.PREPARING };

    function makeRun() {
        return {
            version: VERSION,
            state: STATES.IDLE,
            turn: 0,
            roomIndex: null,
            lastPassage: null,
            history: []
        };
    }

    function validRun(run) {
        return run && run.version === VERSION && Object.prototype.hasOwnProperty.call(TRANSITIONS, run.state);
    }

    function getRun(variables) {
        if (!variables || typeof variables !== "object") {
            throw new TypeError("DungeonEngine needs SugarCube State.variables.");
        }
        if (!validRun(variables.dungeon_run)) {
            variables.dungeon_run = makeRun();
        }
        return variables.dungeon_run;
    }

    function snapshot(run) {
        return {
            version: run.version,
            state: run.state,
            turn: run.turn,
            roomIndex: run.roomIndex,
            lastPassage: run.lastPassage,
            history: run.history.slice()
        };
    }

    function appendHistory(run, event, from, payload) {
        run.history.push({
            event: event,
            from: from,
            to: run.state,
            turn: run.turn,
            roomIndex: run.roomIndex,
            passage: payload && payload.passage ? payload.passage : null
        });
        // Keep save files bounded while preserving recent diagnostics.
        if (run.history.length > 50) {
            run.history.splice(0, run.history.length - 50);
        }
    }

    function dispatch(variables, event, payload) {
        var run = getRun(variables);
        var next = TRANSITIONS[run.state][event];
        if (!next) {
            throw new Error("Invalid dungeon transition: " + run.state + " -> " + event);
        }

        var previous = run.state;
        run.state = next;
        if (event === EVENTS.BEGIN) {
            run.turn = 0;
            run.roomIndex = null;
            run.history = [];
        }
        if (event === EVENTS.START_ROOM) {
            run.roomIndex = payload && Number.isInteger(payload.roomIndex) ? payload.roomIndex : variables.cur_room_num;
        }
        if (event === EVENTS.RESOLVE_ROOM) {
            run.turn += 1;
        }
        if (payload && payload.passage) {
            run.lastPassage = payload.passage;
        }
        appendHistory(run, event, previous, payload);
        return snapshot(run);
    }

    function isRoomView(passage) {
        return passage === "Creature Room" || passage === "Trap Room";
    }

    function syncPassage(variables, passage) {
        var run = getRun(variables);
        var payload = { passage: passage, roomIndex: variables.cur_room_num };

        // This method is deliberately idempotent: a Back link or an auxiliary
        // view may render the same passage again without advancing a turn.
        if (passage === "Scouting Report") {
            if (run.state === STATES.IDLE || run.state === STATES.COMPLETE || run.state === STATES.ABORTED) {
                return dispatch(variables, EVENTS.BEGIN, payload);
            }
        } else if (passage === "Enter Dungeon") {
            if (run.state === STATES.PREPARING) {
                return dispatch(variables, EVENTS.ENTER, payload);
            }
        } else if (isRoomView(passage)) {
            if (run.state === STATES.ENTRANCE || run.state === STATES.BETWEEN_ROOMS) {
                return dispatch(variables, EVENTS.START_ROOM, payload);
            }
        } else if (passage === "Between Rooms") {
            if (run.state === STATES.RESOLVING_ROOM) {
                return dispatch(variables, EVENTS.RESOLVE_ROOM, payload);
            }
        } else if (passage === "Treasure Vault") {
            if (run.state === STATES.ENTRANCE || run.state === STATES.BETWEEN_ROOMS) {
                return dispatch(variables, EVENTS.COMPLETE, payload);
            }
        }
        run.lastPassage = passage;
        return snapshot(run);
    }

    function attach() {
        if (!root.jQuery || !root.State || !root.document) {
            return false;
        }
        root.jQuery(root.document).off(":passageend.dungeonEngine").on(":passageend.dungeonEngine", function (event) {
            var passage = event.passage && event.passage.title ? event.passage.title : root.State.passage;
            try {
                syncPassage(root.State.variables, passage);
            } catch (error) {
                // The legacy passages remain playable if a future passage does
                // not yet have a lifecycle mapping.
                root.console.warn("DungeonEngine lifecycle warning:", error.message);
            }
        });
        return true;
    }

    var api = Object.freeze({
        VERSION: VERSION,
        STATES: STATES,
        EVENTS: EVENTS,
        getRun: getRun,
        dispatch: dispatch,
        syncPassage: syncPassage,
        attach: attach
    });

    // The script is loaded before SugarCube starts the story.  Waiting for
    // :storyready guarantees that State and jQuery are available.
    if (root.jQuery && root.document) {
        root.jQuery(root.document).one(":storyready.dungeonEngine", attach);
    }
    return api;
}));
