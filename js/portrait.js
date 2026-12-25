// Between menus the field still needs its blue surround. Only the shared
// portrait view owns the choices. This view mirrors the live pitch instead.
function bb2LiveBands(game) {
    'use strict';
    const portrait = matchMedia('(orientation: portrait)');
    const panel = document.getElementById('bb-live-bands').content.firstElementChild.cloneNode(true);
    const card = panel.querySelector('header'), tray = panel.querySelector('.sports-touch-choices');
    const inning = card.querySelector('h2'), batter = card.querySelector('p');
    const count = tray.querySelector('.bb-count'), numbers = count.querySelectorAll('b');
    const hold = tray.querySelector('button'), caption = hold.querySelector('span'), hint = hold.querySelector('small');
    let scene, pointer, pitch;

    function layout() {
        if (!panel.isConnected) return;
        const field = game.canvas.getBoundingClientRect();
        card.style.height = Math.max(0, Math.floor(field.top)) + 'px';
        tray.style.top = Math.ceil(field.bottom) + 'px';
    }

    // Capture just the initiating finger. Lifting outside the target still
    // releases this pitch, but a cancelled gesture must never fire a swing.
    function cancel() {
        if (!pitch) return;
        if (scene.ib === pitch && pitch.swingPressed && scene.sys.isActive()) {
            pitch.swingPressed = false;
            scene.stopChargeMonitor();
        }
        pointer = pitch = null;
    }
    hold.addEventListener('contextmenu', event => event.preventDefault());
    hold.addEventListener('pointerdown', event => {
        if (event.button !== 0 || !event.isPrimary || pitch || hold.hidden ||
            !scene?.scanInput?._isCharge() || scene.ib.swingPressed) return;
        event.preventDefault();
        hold.setPointerCapture(event.pointerId);
        pointer = event.pointerId;
        pitch = scene.ib;
        scene.scanInput._pd();
    });
    hold.addEventListener('pointerup', event => {
        if (event.pointerId !== pointer) return;
        const release = scene.ib === pitch && pitch.swingPressed && scene.sys.isActive();
        pointer = pitch = null;
        if (release) scene.scanInput._pu();
    });
    for (const name of ['pointercancel','lostpointercapture']) {
        hold.addEventListener(name, event => { if (event.pointerId === pointer) cancel(); });
    }

    function remove() {
        cancel();
        panel.remove();
        scene = null;
    }

    function text(node, value) {
        if (node.textContent !== value) node.textContent = value;
    }

    function refresh() {
        const next = game.scene.isActive('GameScene') && game.scene.getScene('GameScene');
        if (!next || NarbeSportsCanvas.current(next)) {
            if (scene) remove();
            return;
        }
        if (scene !== next) {
            scene = next;
            panel.classList.toggle('contrast', bb2HighContrast());
            document.body.append(panel);
            layout();
        }

        const { gs, ib } = scene;
        if (!gs) return;
        text(inning, (gs.half === 'top' ? 'Top' : 'Bottom') + ' of the ' + (ORDINALS[gs.inning] || gs.inning));
        text(batter, bb2TeamName(scene.battingColor().name) + ' batting');
        // Only Hold to Charge opens this input window. Pick a Swing also
        // has a moving ball, but waits for its own untimed choices.
        const canSwing = !!(ib?.active && ib.waitingForSwing && !ib.swingReleased);
        if (pitch && (pitch !== ib || !canSwing)) cancel();
        if (hold.hidden === canSwing) {
            hold.hidden = !canSwing;
            count.hidden = canSwing;
        }
        if (!canSwing) {
            text(numbers[0], String(gs.balls));
            text(numbers[1], String(gs.strikes));
            text(numbers[2], String(gs.outs));
            return;
        }
        const ready = ib.swingPressed && ib.ballInStrikeZone;
        const type = { bunt:'Bunt', normal:'Normal swing', power:'Power swing' }[ib.announcedSwingType];
        hold.classList.toggle('current', ib.swingPressed);
        hold.classList.toggle('release', ready);
        if (bb2TapCharge() && (!ib.swingPressed || ib.switchCharge)) {
            const select = window.NarbeSwitchInput.label('select');
            text(caption, !ib.swingPressed ? 'Charge' : ib.adjustingPower ? 'Adjust Power' : ready ? 'Swing Now' : 'Wait for the Cue');
            text(hint, ib.shotCue || (!ib.swingPressed ? select + ' to charge or hold here to swing.' :
                ib.adjustingPower ? 'Adjust power and lock it.' : type + ' · ' + select + ' to swing at the cue.'));
            return;
        }
        text(caption, !ib.swingPressed ? 'Hold to Swing' : ready ? 'Release Now' : 'Keep Holding');
        text(hint, !ib.swingPressed ? 'Hold here or hold ' + window.NarbeSwitchInput.label('select') + '. Release at the cue.' :
            ready ? type : type + ' · Wait for the release cue');
    }

    function orient() {
        game.events.off('poststep', refresh);
        if (!portrait.matches) return remove();
        game.events.on('poststep', refresh);
        refresh();
        layout();
    }
    portrait.addEventListener('change', orient);
    window.addEventListener('resize', layout);
    window.addEventListener('blur', cancel);
    game.scale.on('resize', layout);
    game.events.once('destroy', () => {
        portrait.removeEventListener('change', orient);
        window.removeEventListener('resize', layout);
        window.removeEventListener('blur', cancel);
        game.scale.off('resize', layout);
        game.events.off('poststep', refresh);
        remove();
    });
    orient();
}
