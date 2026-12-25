// novidades.js — o quadro "O que mudou" da aba Início. A versão mais nova vem primeiro; as outras ficam recolhidas.
import { esc } from './util.js?v=0.85';

const NOVIDADES = [
  { versao: '0.85', titulo: 'Dano do ritual separado do dano da arma, e 17 correções pelo livro',
    adicionado: [
      'Dano da arma e dano do Amaldiçoar Arma em linhas separadas: no cartão da arma, na macro e no resultado da rolagem.',
      'O dado do "efeito elemental ao símbolo" aparece com o nome dele, e também pode ser somado direto na macro, em "+ Ritual" (com a regra Conjuração Complexa).',
      'Botão para somar Ritual Potente e Ritual Intenso no dano da arma amaldiçoada, em Combate e nas macros. É regra da casa, também na lista de regras opcionais: combine com o mestre.',
      'Profissão: um item a mais por missão, de categoria I, II ou III pelo grau de treinamento.',
      'Eclético com Engenhosidade em NEX 75%: a opção de fazer o teste como expert, por 6 PE.',
    ],
    atualizado: [
      'Resistências que agora entram sozinhas: Inabalável, Resistir a Elemento, Transtornado Arrependido e, quando machucado, Inquebrável e Sangue Prazeroso.',
      'Inquebrável: +5 na Defesa quando machucado, e morrendo você continua consciente.',
      'Mira de Elite reconhece as armas de balas longas: dá a proficiência e soma o Intelecto.',
      'Graduado: os rituais do Grimório Ritualístico entram na conta dos que você pode conhecer.',
    ],
    corrigido: [
      'Universitário: +1 no limite de PE por turno. Combatente Esforçado: +1 PE por NEX. Vitalidade Sofrida: os PV mudam.',
      'Operário sabe usar a arma escolhida como Ferramenta de Trabalho. Remendão reduz a categoria dos equipamentos gerais.',
      'Bônus iguais de itens amaldiçoados não se acumulam mais. Reduções no custo de rituais também não, fora a do Ritual Predileto.',
      'Pré-requisitos que o site não conferia: habilidades de classe e de trilha, "um atributo ou outro" e capacidade de conjurar rituais.',
      'Macro com o dano escrito à mão esquecia o ritual conjurado na arma. Ritual com o elemento no nome, como "Amaldiçoar Arma (Sangue)", não mudava a arma.',
    ] },
  { versao: '0.84.2', titulo: 'Nenhum clique sem resposta no Amaldiçoar Arma',
    adicionado: [
      'Botão "+ Ritual de um aliado" no cartão de cada arma: soma Amaldiçoar Arma ou Arma Atroz conjurado por outra pessoa, sem custo, até o fim da cena.',
      'O cartão da arma mostra o Amaldiçoar Arma marcado em Editar arma, com ✕ para tirar.',
    ],
    atualizado: [
      'Quando algo não dá certo com uma janela aberta (falta de PE, escolha que falta), o motivo aparece dentro da própria janela.',
      'Editar arma: escolher a forma do Amaldiçoar Arma já escreve o dano.',
    ],
    corrigido: [
      'Macros, "+ Ritual": com o ritual já marcado na arma, todos os cartões ficavam travados com "a arma já tem" e o clique não fazia nada. Agora a escolha da macro vale no lugar do que a arma tinha, sem somar os dois.',
      'Macros: modificação, maldição ou condição que já conta sozinha fica apagada e diz o motivo ao ser tocada.',
    ] },
  { versao: '0.84.1', titulo: 'Amaldiçoar Arma e Fortalecimento Sensorial funcionando de verdade',
    adicionado: [
      'Botão "Conjurar Amaldiçoar Arma" (e "Conjurar Arma Atroz") no cartão de cada arma, em Combate, e dentro de Editar arma.',
      'A janela de conjurar pergunta qual arma recebe o ritual e mostra as opções que a ficha tem: Acelerar, Ampliar, efeito elemental na 1ª etapa, componente, Extrapolar e as outras. O que falta liberar aparece no fim, com o motivo.',
      'O cartão da arma mostra o ritual, quanto ele dá e até quando dura, com ✕ para tirar.',
    ],
    atualizado: [
      'Macros: "Conjurar ao executar" abre a janela de conjurar com todas as opções para Amaldiçoar Arma, Arma Atroz e Fortalecimento Sensorial. Se o ritual já estiver valendo, a macro não cobra nem soma de novo.',
    ],
    corrigido: [
      'Conjurar Amaldiçoar Arma gastava os PE e não mudava a arma. Agora o dano entra no ataque, também no revólver (na munição), e sai no fim da cena.',
      'Fortalecimento Sensorial: conjurar liga o efeito na ficha. A forma verdadeira dá +10 em Defesa e Reflexos e imunidade a surpreendido e desprevenido; a discente e a verdadeira lembram o −1d20 dos inimigos contra você.',
      'Editar arma: ao trocar a forma do Amaldiçoar Arma, o dano acompanha (a verdadeira é 4d6).',
    ] },
  { versao: '0.84', titulo: '0 PV, dano massivo, descanso e medo como no livro',
    adicionado: [
      'Botões "Estabilizar" e "Acalmar" no Status operacional, com a DT que sobe 5 a cada vez na cena.',
      'Dano massivo: ao sofrer de uma vez metade ou mais dos PV totais, a janela do teste de Fortitude abre sozinha.',
      'Efeito de medo Encorajamento: o +1d20 fica guardado até você escolher o teste.',
    ],
    atualizado: [
      'O novo turno conta sozinho os turnos morrendo e enlouquecendo, na ficha e no combate do mestre.',
      'Efeitos de medo: o site rola as rodadas, troca a paralisia por abalado, tira o ponto de atributo do Trauma e devolve a Sanidade de quem se entregou.',
      'Mestre: dano mental tira PV de pessoas, cultistas e animais.',
    ],
    corrigido: [
      'PV, PE, Sanidade e PD param em 0. Com 0 PV o agente fica inconsciente e morrendo; com 0 de Sanidade, enlouquecendo.',
      'Curar PV só acorda. A contagem dos três turnos vale para a cena toda, mesmo com turnos separados.',
      'PV temporários somem no fim da cena.',
      'Dormir e alimentar-se: uma vez por interlúdio.',
      'Efeitos de medo acabam ao recuperar 1 ponto de Sanidade. Histeria tira 1 dado dos ataques, e não 2.',
    ] },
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
