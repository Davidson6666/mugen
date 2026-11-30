import { useMenu } from '../context/MenuContext.js';
import { useMenuInput } from '../utils/useMenuInput.js';
import { currentControls, keyLabel } from '../utils/controls.js';
import { PALETTE } from '../utils/palette.js';
import { DiagonalBackdrop, Label, MenuOption } from './cvs2.jsx';

export default function HowToPlayScreen() {
  const { resetTo } = useMenu();
  const controls = currentControls();
  const back = () => resetTo('mainMenu');

  useMenuInput({
    onConfirm: back,
    onCancel: back,
  });

  const keys = (player, actions) =>
    actions.map(action => keyLabel(controls[player][action])).join(' / ');

  const commands = [
    ['Movimento', ['up', 'left', 'down', 'right']],
    ['Soco', ['punch']],
    ['Chute', ['kick']],
    ['Especial', ['special']],
  ];

  const rules = [
    'Vença dois rounds para ganhar.',
    'Cada round dura até 120 segundos.',
    'No desempate, não há cronômetro.',
    'Ataque para reduzir a vida adversária.',
    'No fim do tempo, vence quem tem mais vida.',
    'Consulte os golpes no menu de pausa.',
    'Pratique na área de treino.',
  ];

  return (
    <div className="cvs2-screen" role="main" aria-label="Como jogar">
      <svg className="cvs2-svg" viewBox="0 0 1280 720">
        <DiagonalBackdrop lattice={false} topWord="" bottomWord="" />

        <Label x={48} y={90} size={90} display>
          COMO JOGAR
        </Label>

        {[40, 650].map(x => (
          <rect key={x} x={x} y={125} width={590} height={465}
            rx={12} fill="#101421"
            stroke={PALETTE.fieldYellow} strokeWidth={3} />
        ))}

        <Label x={65} y={175} size={36} fill={PALETTE.fieldYellow}>
          CONTROLES
        </Label>

        <Label x={345} y={220} size={25} anchor="middle">
          JOGADOR 1
        </Label>

        <Label x={505} y={220} size={25} anchor="middle">
          JOGADOR 2
        </Label>

        {commands.map(([action, bindings], index) => (
          <g key={action}>
            <Label x={65} y={265 + index * 48} size={27}>
              {action}
            </Label>

            {[0, 1].map(player => (
              <Label key={player}
                x={345 + player * 160}
                y={265 + index * 48}
                size={24}
                anchor="middle"
                fill={PALETTE.fieldYellow}>
                {keys(player, bindings)}
              </Label>
            ))}
          </g>
        ))}

        <Label x={65} y={458} size={24}>
          Pulo: cima ou tecla configurada
        </Label>
        <Label x={65} y={493} size={24}>
          Defesa: segure para trás
        </Label>
        <Label x={65} y={528} size={24}>
          Pausa: ESC ou SHIFT
        </Label>
        <Label x={65} y={563} size={24}>
          Altere as teclas em Configurações
        </Label>

        <Label x={675} y={175} size={36} fill={PALETTE.fieldYellow}>
          REGRAS DA PARTIDA
        </Label>

        {rules.map((rule, index) => (
          <Label key={rule} x={675} y={230 + index * 48} size={25}>
            {rule}
          </Label>
        ))}

        <Label x={48} y={665} size={24}>
          ESC / ENTER — VOLTAR
        </Label>

        <MenuOption x={850} y={615} width={380}
          label="VOLTAR AO MENU"
          active onClick={back} />
      </svg>
    </div>
  );
}
