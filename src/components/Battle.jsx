import { useCallback, useEffect, useRef, useState } from 'react';
import GameCanvas from './GameCanvas.jsx';
import TouchControls from './TouchControls.jsx';
import { wantsTouchControls } from '../utils/touchKeys.js';
import MoveList from './MoveList.jsx';
import { useMenu } from '../context/MenuContext.js';
import { useGame } from '../context/GameContext.js';
import { useMenuInput } from '../utils/useMenuInput.js';
import { connectedGamepads, buttonDown, PAD_BUTTONS, padLabel } from '../utils/gamepad.js';
import { useGamepads } from '../utils/useGamepads.js';
import { PALETTE } from '../utils/palette.js';
import { Label, MenuOption } from './cvs2.jsx';
import { STORY_LADDER } from '../data/storyLadder.js';

const PAUSE_KEYS = ['Escape', 'ShiftLeft', 'ShiftRight'];
const PAUSE_OPTIONS = [
  { id: 'resume', label: 'CONTINUAR' },
  { id: 'moves', label: 'LISTA DE GOLPES' },
  { id: 'quit', label: 'SAIR PARA O MENU' },
];

export default function Battle() {
  const { resetTo } = useMenu();
  const { setup, finishMatch } = useGame();
  const [paused, setPaused] = useState(false);
  const [pauseIndex, setPauseIndex] = useState(0);
  // Partida online: cada um pausa a sua tela e avisa o outro (que tambem ve a
  // pausa). O cliente da rede nasce dentro do GameCanvas e chega aqui por netRef.
  const online = setup.mode === 'online';
  const localIndex = online ? (setup.localPlayerIndex ?? 0) : 0;
  const netRef = useRef(null);
  const pausedRef = useRef(false);
  const [remotePaused, setRemotePaused] = useState(false);
  const remoteSeenRef = useRef(0);
  // Area de treino: o boneco fica parado ou defende (trocado na pausa).
  const [dummyMode, setDummyMode] = useState('stand');
  const [touch] = useState(wantsTouchControls);
  const training = setup.mode === 'training';
  const pauseOptions = training
    ? [PAUSE_OPTIONS[0], { id: 'dummy', label: `BONECO: ${dummyMode === 'block' ? 'DEFENDE' : 'PARADO'}` }, ...PAUSE_OPTIONS.slice(1)]
    : PAUSE_OPTIONS;
  // Lista de golpes aberta por cima da pausa, e de qual jogador (0 = 1P).
  const [moveListPlayer, setMoveListPlayer] = useState(null);
  const listOpenRef = useRef(false);
  const scrollRef = useRef(null);
  const pads=useGamepads();

  useEffect(() => {
    listOpenRef.current = moveListPlayer !== null;
  }, [moveListPlayer]);

  const handleNet = useCallback((net) => { netRef.current = net; }, []);
  const sendPause = useCallback((on) => {
    if (online) netRef.current?.sendControl('pause', { on });
  }, [online]);
  const setPausedSynced = useCallback((next) => {
    pausedRef.current = next;
    setPaused(next);
    sendPause(next);
  }, [sendPause]);

  // O adversario avisou que pausou (ou voltou).
  const handleRemotePause = useCallback((payload) => {
    remoteSeenRef.current = Date.now();
    setRemotePaused(Boolean(payload?.on));
  }, []);

  // Enquanto estou pausado repito o aviso, e se o aviso dele parar de chegar a
  // tela dele some sozinha: nenhuma mensagem perdida deixa a pausa presa.
  useEffect(() => {
    if (!online) return undefined;
    const timer = setInterval(() => {
      if (pausedRef.current) sendPause(true);
      if (remoteSeenRef.current && Date.now() - remoteSeenRef.current > 3500) setRemotePaused(false);
    }, 1000);
    return () => {
      clearInterval(timer);
      if (pausedRef.current) sendPause(false);
    };
  }, [online, sendPause]);

  // ESC e Shift sao compartilhados: no Versus Player qualquer um dos dois
  // jogadores pausa com a mesma tecla.
  useEffect(() => {
    const onKeyDown = (event) => {
      if (!PAUSE_KEYS.includes(event.code)) return;
      event.preventDefault();
      // Com a lista aberta, ESC so fecha a lista e volta para a pausa.
      if (listOpenRef.current) {
        setMoveListPlayer(null);
        return;
      }
      setPausedSynced(!pausedRef.current);
      setPauseIndex(0);
      setMoveListPlayer(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setPausedSynced]);

  // Kept alive while paused: Start must also be able to resume the match.
  useEffect(()=>{
    const previous=new Map();
    let frame;
    const poll=()=>{
      const connected=connectedGamepads();
      connected.forEach((pad,player)=>{
        const identity=pad?`${pad.index}:${pad.id}`:null;
        const before=previous.get(player);
        const pause=buttonDown(pad,PAD_BUTTONS.pause),moves=buttonDown(pad,PAD_BUTTONS.moves);
        if(pause && !(before?.identity===identity&&before.pause)) {
          if(listOpenRef.current)setMoveListPlayer(null);
          else setPausedSynced(!pausedRef.current);
          setPauseIndex(0);
        } else if(moves && !(before?.identity===identity&&before.moves)) {
          setPausedSynced(true);
          // Online so existe a lista do meu lutador (1P na tela de quem joga).
          const target=online?0:player;
          setMoveListPlayer(current=>current===target?null:target);
          setPauseIndex(0);
        }
        previous.set(player,{identity,pause,moves});
      });
      frame=requestAnimationFrame(poll);
    };
    frame=requestAnimationFrame(poll);
    return ()=>cancelAnimationFrame(frame);
  },[setPausedSynced,online]);

  const onMove = (_player, direction) => {
    if (moveListPlayer !== null) {
      if (direction === 'left' || direction === 'right') {
        if (!online) setMoveListPlayer((current) => 1 - current);
      } else scrollRef.current?.scrollBy({ top: direction === 'up' ? -90 : 90, behavior: 'smooth' });
      return;
    }
    if (direction === 'up' || direction === 'down') {
      setPauseIndex((current) => (current + (direction === 'up' ? -1 : 1) + pauseOptions.length)
        % pauseOptions.length);
    }
  };

  const onConfirm = (index = pauseIndex) => {
    if (moveListPlayer !== null) return;
    const option = pauseOptions[index].id;
    if (option === 'resume') setPausedSynced(false);
    else if (option === 'dummy') setDummyMode((mode) => (mode === 'block' ? 'stand' : 'block'));
    else if (option === 'moves') setMoveListPlayer(0);
    else resetTo('mainMenu');
  };

  const onCancel = () => {
    if (moveListPlayer !== null) setMoveListPlayer(null);
    // ESC and Start are handled by the independent pause listeners.
  };

  // O cancelar do menu (K) so fecha a lista de golpes: ESC ja e tratado pelo
  // listener de pausa acima, e os dois juntos alternariam a pausa duas vezes.
  useMenuInput({ onMove, onConfirm: () => onConfirm(), onCancel, twoPlayers:true }, paused);

  const handleMatchEnd = useCallback((result) => {
    finishMatch(result);
    // Vencer a ultima luta da campanha pula a tela de resultado normal e vai
    // direto pra tela de vitoria do Modo Historia.
    const isFinalStoryWin = setup.mode === 'story' && result.winner === 0
      && setup.storyIndex >= STORY_LADDER.length - 1;
    resetTo(isFinalStoryWin ? 'storyEnding' : 'result');
  }, [finishMatch, resetTo, setup]);

  return (
    <div className="screen screen--battle">
      <GameCanvas setup={setup} paused={paused} onMatchEnd={handleMatchEnd} dummyMode={dummyMode} onNet={handleNet} onRemotePause={handleRemotePause} />
      {touch && <TouchControls hidden={paused} />}

      {online && remotePaused && !paused && (
        // O adversario pausou: a mesma faixa da pausa, sem opcoes (quem pausou
        // e quem retoma).
        <div className="cvs2-screen cvs2-screen--overlay">
          <svg className="cvs2-svg" viewBox="0 0 1280 720">
            <rect width={1280} height={720} fill={PALETTE.ink} opacity={0.6} />
            <rect x={-10} y={200} width={1300} height={130} fill={PALETTE.fieldYellow} stroke={PALETTE.ink} strokeWidth={8} />
            <Label x={640} y={305} size={120} anchor="middle" stroke={14}>PAUSA</Label>
            <Label x={640} y={400} size={40} anchor="middle" stroke={7}>O ADVERSÁRIO PAUSOU A PARTIDA</Label>
            <Label x={640} y={450} size={26} weight={600} anchor="middle" stroke={5}>AGUARDANDO ELE CONTINUAR</Label>
          </svg>
        </div>
      )}

      {paused && (
        // Pausa no padrao dos anuncios do HUD: luta escurecida e faixa amarela.
        <div className="cvs2-screen cvs2-screen--overlay">
          {moveListPlayer === null && <svg className="cvs2-svg" viewBox="0 0 1280 720">
            <rect width={1280} height={720} fill={PALETTE.ink} opacity={0.6} />
            <rect x={-10} y={200} width={1300} height={130} fill={PALETTE.fieldYellow} stroke={PALETTE.ink} strokeWidth={8} />
            <Label x={640} y={305} size={120} anchor="middle" stroke={14}>PAUSA</Label>
            {pauseOptions.map((option, index) => (
              <MenuOption
                key={option.id}
                x={440 - index * 18} y={370 + index * (pauseOptions.length > 3 ? 60 : 72)} width={400}
                label={option.label}
                active={index === pauseIndex}
                onPointerEnter={() => setPauseIndex(index)}
                onClick={() => onConfirm(index)}
              />
            ))}
            <Label x={640} y={640} size={24} weight={600} anchor="middle" stroke={5}>
              {pads.some(Boolean)?`${pads.filter(Boolean).map(p=>padLabel('pause',p.family)).join(' / ')} RETOMA · ${padLabel('moves',(pads[0]??pads[1]).family)} LISTA DE GOLPES`:'ESC OU SHIFT RETOMA'}
            </Label>
          </svg>}
          {moveListPlayer !== null && (
            <MoveList
              characterIds={online ? [setup.characters[localIndex]] : setup.characters}
              player={online ? 0 : moveListPlayer}
              ownOnly={online}
              scrollRef={scrollRef}
            />
          )}
        </div>
      )}
    </div>
  );
}
