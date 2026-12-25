// novidades.js — o quadro "O que mudou" da aba Início. A versão mais nova vem primeiro; as outras ficam recolhidas.
import { esc } from './util.js?v=0.83';

const NOVIDADES = [
  { versao: '0.83', titulo: 'Painel da trilha, rituais e penalidades nos macros',
    adicionado: [
      'Janela "Painel da trilha" para todas as trilhas, com o texto completo do livro e os botões de cada habilidade. As habilidades da classe aparecem no mesmo painel.',
      'Possuído (pontos de possessão e os presentes da Entidade), Performático, Caçador, Agente Secreto, Maledictólogo, Granadeiro, Criptologista e Parapsicólogo: reservas, escolhas e efeitos entram na ficha.',
      'Técnico e Muambeiro: escolha o item na lista. O site cobra os PE e tira o item improvisado no fim da cena.',
      'Macros: "+ Ritual" soma Amaldiçoar Arma, Arma Atroz e outros rituais que mudam o ataque. "+ Penalidade" soma condições, alvo em corpo a corpo, camuflagem e outras situações.',
      'Macros: "Outro ajuste no teste", para qualquer valor que o mestre pedir.',
      'Interlúdio: "Receber de um aliado", para os benefícios da trilha de outro agente.',
    ],
    atualizado: [
      'Incursor: Alvo Prioritário pergunta o VD e liga a margem de ameaça.',
      'Médico de Campo: cura em você ou no aliado, com mais dados por mais PE.',
      'Perseverante: Fuga Obstinada, Determinação Inquestionável e Só Mais um Passo com botão.',
      'Aniquilador: as Técnicas Secretas aparecem ao atacar com a arma favorita.',
      'Performático: Frase de Efeito aparece na janela do dano crítico.',
    ],
    corrigido: [
      'Versatilidade entrega a primeira habilidade também do Incursor, do Graduado e da Lâmina Paranormal.',
      'Novo interlúdio desliga o que valia até o próximo interlúdio.',
    ] },
  { versao: '0.82', titulo: 'Monstruoso, macros e regras de teste',
    adicionado: [
      'Janela "Modificações do Monstruoso" para as três versões da trilha (Combatente, Especialista e Ocultista): escolha o elemento, faça a etapa do dia e veja o que está valendo. Atributos, PE, Defesa, resistências, perícias, dano e DT dos rituais entram sozinhos na ficha.',
      'Na mesma janela: sacrificar pontos de atributo, escolher perícias, marcar rituais na pele, usar os poderes do braço e testar fome e sede.',
      'Macros: cada passo aceita modificações, maldições, poderes e habilidades, sem mudar a arma da ficha.',
      'Macros: passo novo "Usar poder ou habilidade", e a conta do teste, do dano e do custo antes de rolar.',
      'Combate: o uso de 2 PE das maldições Antielemento, Energética, Consumidora e Erosiva.',
      'Este quadro de novidades.',
    ],
    atualizado: [
      'Quem usa arma ou proteção sem proficiência perde 2 dados, como no livro.',
      'Condições parecidas não se somam mais: vale a mais severa.',
      'Bônus em todos os testes de perícia agora entram também nos ataques.',
      'Penalidade maior que os dados do atributo rola a quantidade certa e fica com o pior.',
      'Abalado de novo vira apavorado, com um botão na condição.',
      'Importar do C.R.I.S.: o site deles fechou, então o caminho principal é a cópia .json.',
    ],
    corrigido: [
      'Uma ficha com problema não trava mais a lista de agentes: ela aparece com aviso e as outras abrem.',
      'Mundano com Evolução por Patentes voltou a abrir.',
      'CRÍTICO só aparece quando o ataque acerta a Defesa.',
      'Macro gasta munição e respeita arma vazia e paralisia.',
      'Resguardar Espírito dá o bônus de Vontade.',
      'Combate do Mestre: agente adicionado só pelo nome pode ter o PV máximo mudado.',
      'Gota e Pulmão Ruim cobram o dano também na janela de gastar PE.',
      'Empuxo não é mais oferecida para armas de fogo.',
    ] },
  { versao: '0.81', titulo: 'Dano detalhado e aba Combate',
    adicionado: ['O resultado do dano mostra de onde vem cada parte.', '"De onde vêm esses números" em cada arma, e a lista "Seus poderes de ataque".'],
    atualizado: ['Aba Combate com um cartão por arma e os botões Atacar, Dano e Crítico.', 'Especialista em Matar e Ataque Especial em uma escolha só. Ataque Furtivo é cobrado apenas se acertar.'],
    corrigido: ['Assassinar dobra mesmo os dados furtivos.', 'Arma criada com dano fixo ou com "1D6" maiúsculo rola certo.'] },
  { versao: '0.80', titulo: 'Tipos de ataque das armas',
    adicionado: ['Troca entre Força e Agilidade nas armas ágeis, como o Florete.', 'Arremesso, uma ou duas mãos, rajada e outros jeitos de atacar.', 'Ataque desarmado e Arma improvisada na lista de armas.'],
    atualizado: ['Arma ágil começa com o maior dos dois atributos.'],
    corrigido: ['Arco composto e Estilingue somam a Força no dano.', 'Motosserra e A Antena atacam com −1d20.'] },
  { versao: '0.79', titulo: 'Não transcender e NEX separado do nível',
    adicionado: ['Regra opcional "Não transcender" e o botão "Não transcender desta vez".'],
    atualizado: ['Aprender um ritual sobe o NEX quando ele é separado do nível.'],
    corrigido: ['Ligar NEX e Nível separados não derruba mais o agente para o nível 1.', '"+ Nível" e "+ Prestígio" não sobem mais o NEX.'] },
];
const COLUNAS = [['adicionado', 'Adicionado'], ['atualizado', 'Atualizado'], ['corrigido', 'Corrigido']];
const colunas = v => `<div class="grade c3">${COLUNAS.map(([k, nome]) => `<div><h3 class="titulo-vermelho">${nome}</h3><ul class="novidades-lista">${v[k].map(t => `<li>${esc(t)}</li>`).join('')}</ul></div>`).join('')}</div>`;
export function quadroNovidades() {
  const [nova, ...antigas] = NOVIDADES;
  return `<section class="painel novidades" aria-labelledby="novidades-titulo"><div class="titulo-secao"><h2 class="faixa" id="novidades-titulo">O que mudou na ${nova.versao}</h2><span class="apagado">${esc(nova.titulo)}</span></div>${colunas(nova)}
    ${antigas.map(v => `<details class="texto-livro-box"><summary>${v.versao} · ${esc(v.titulo)}</summary>${colunas(v)}</details>`).join('')}</section>`;
}
