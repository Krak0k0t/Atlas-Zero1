import type { EventBus } from '../core/EventBus';
import type { InspectContent, InteractableObject } from '../core/types';
import type { ObservatoryExpeditionArea } from '../scene/ObservatoryExpeditionArea';
import type { StorySequenceSystem } from '../systems/StorySequenceSystem';

export interface ObservatoryInteractableDeps {
  observatoryArea: ObservatoryExpeditionArea;
  bus: EventBus;
  story: StorySequenceSystem;
  isOnLand: () => boolean;
}

/**
 * Task 7 (Section 5 & Section 7) — All interactive landmarks along the Eastern Cliffs Road
 * and inside the Old Observatory of Caldera (7 primary Observatory objects + Gate + Watchpost).
 */
export function buildObservatoryInteractables(deps: ObservatoryInteractableDeps): InteractableObject[] {
  const { observatoryArea, bus, story, isOnLand } = deps;
  const a = observatoryArea.anchors;

  const inspect = (id: string, content: InspectContent, trackClue = true) => {
    bus.emit('audio:sfx', { effect: 'parchment' });
    if (trackClue) {
      story.recordObservatoryInspection(id);
    }
    bus.emit('interaction:inspect', { content });
  };

  return [
    // Eastern Port Gate (tells player why gate is closed before "Чужая запись", or serves as expedition signpost after!)
    {
      id: 'cliff_gate_notice',
      label: 'Восточные ворота · Дорога на утёсы',
      actionVerb: 'Осмотреть',
      object3D: a.cliffGate,
      getWorldPosition: (t) => a.cliffGate.getWorldPosition(t),
      radius: 3.4,
      isAvailable: () => isOnLand(),
      onInteract: () => {
        if (!story.isObservatoryUnlocked()) {
          inspect(
            'cliff_gate_notice',
            {
              id: 'cliff_gate_notice',
              title: 'Восточные ворота порта Кальдера',
              subtitle: 'Вход на скальную дорогу закрыт',
              category: 'document',
              body: [
                'Тяжёлый дубовый шлагбаум перегораживает каменную лестницу, ведущую вверх к восточным утёсам. На табличке портовой управы свежая сургучная печать.',
                'Прежде чем подниматься за пределы гавани, завершите расследование «Чужой записи» в Портовом архиве и поговорите со смотрителем Лоренцем Келлом.',
              ],
              quote: '«Подъём к Старой Обсерватории закрыт распоряжением управы Морвена.»',
            },
            false
          );
        } else {
          inspect(
            'cliff_gate_notice',
            {
              id: 'cliff_gate_notice',
              title: 'Восточный подъём к Старой Обсерватории',
              subtitle: 'Дорога через восточные утёсы открыта',
              category: 'vista',
              body: [
                'Шлагбаум отведён в сторону. Впереди вьётся высеченная в известняке старая тропа — через нижнюю смотровую площадку, остатки укреплений и каменный мост над расщелиной прямо к медному куполу на вершине утёса.',
                'В свежей пыли на первых ступенях отчётливо видны следы подкованных дорожных сапог — кто-то поднимался по этой лестнице совсем недавно.',
              ],
              quote: '«Старая Обсерватория · 180 шагов вверх по восточному гребню.»',
            },
            false
          );
        }
      },
    },

    // Abandoned Watchpost Signal Mirror (midway along the cliff ascent overlooking Meridian!)
    {
      id: 'watchpost_mirror',
      label: 'Заброшенный пост наблюдения',
      actionVerb: 'Осмотреть',
      object3D: a.watchpostTablet,
      getWorldPosition: (t) => a.watchpostTablet.getWorldPosition(t),
      radius: 3.4,
      isAvailable: () => isOnLand() && story.isObservatoryUnlocked(),
      onInteract: () => {
        inspect(
          'watchpost_mirror',
          {
            id: 'watchpost_mirror',
            title: 'Заброшенный пост наблюдения',
            subtitle: 'Старые укрепления над бухтой Кальдеры',
            category: 'vista',
            body: [
              'Отсюда вся гавань Кальдеры видна как на ладони: каменный мол, торговые суда у пирсов и белый корпус «Меридиана», пришвартованный внизу у Главного причала.',
              'Когда-то гарнизон передавал отсюда световые сигналы между портом и куполом Обсерватории. Латунное зеркало гелиографа треснуло от соли и ветра, но на станине кто-то мелом пометил недавнюю дату — «29 окт.» — и стрелку на север, к каменному мосту.',
            ],
            quote: '«С высоты бухта кажется спокойной, но за обрывом ветер несёт запах иного моря.»',
          },
          false
        );
      },
    },

    // 1/7. Каменная табличка с координатами (Courtyard Pedestal — CLUE FOR OUTER RING!)
    {
      id: 'obs_coordinate_tablet',
      label: 'Каменная табличка с координатами',
      actionVerb: 'Прочесть',
      object3D: a.coordinateTablet,
      getWorldPosition: (t) => a.coordinateTablet.getWorldPosition(t),
      radius: 3.2,
      isAvailable: () => isOnLand() && story.isObservatoryUnlocked(),
      setHighlighted: (h) => observatoryArea.setHighlight('obs_coordinate_tablet', h),
      onInteract: () => {
        inspect('obs_coordinate_tablet', {
          id: 'obs_coordinate_tablet',
          title: 'Каменная табличка с координатами',
          subtitle: 'Двор Старой Обсерватории · Ориентир Внешнего кольца',
          category: 'document',
          body: [
            'Высеченная в известняке плита на каменном постаменте изъедена морской солью, но глубокие штрихи латунной инкрустации ещё легко читаются.',
            'На плите изображена роза горизонтов Старой Обсерватории. Внешнее кольцо астролябии должно смотреть строго к исчезнувшему проливу на юго-востоке, где берег уходит в дымку.',
          ],
          quote:
            '«I. ВНЕШНЕЕ КОЛЬЦО (ГОРИЗОНТ): выстави азимут исчезнувшего пролива — сектор 120° · ЮВ, третья риска от северного румба.»',
        });
      },
    },

    // 2/7. Сломанный измерительный прибор (Courtyard Sea-Edge Theodolite)
    {
      id: 'obs_broken_instrument',
      label: 'Сломанный измерительный прибор',
      actionVerb: 'Осмотреть',
      object3D: a.brokenInstrument,
      getWorldPosition: (t) => a.brokenInstrument.getWorldPosition(t),
      radius: 3.1,
      isAvailable: () => isOnLand() && story.isObservatoryUnlocked(),
      setHighlighted: (h) => observatoryArea.setHighlight('obs_broken_instrument', h),
      onInteract: () => {
        inspect('obs_broken_instrument', {
          id: 'obs_broken_instrument',
          title: 'Сломанный угломерный теодолит',
          subtitle: 'Южная балюстрада двора · Следы поспешного осмотра',
          category: 'artifact',
          body: [
            'Тяжёлый латунный теодолит на чугунной треноге погнут резким ударом — словно кто-то в спешке сбил старую настройку, чтобы скрыть направление наблюдения.',
            'Однако заклинивший стопорный винт намертво застрял в пазу у отметки «120° ЮВ», а на свежей царапине оправы нет ни следа зелёной патины. Прибором пользовались совсем недавно — задолго после официального закрытия Обсерватории.',
          ],
          quote: '«Стопор сорван недавно. Застывший визир всё ещё указывает на юго-восток — ровно 120°.»',
        });
      },
    },

    // 3/7. Звёздная карта (Ground Hall Center Table — CLUE FOR MIDDLE RING!)
    {
      id: 'obs_star_chart',
      label: 'Звёздная карта',
      actionVerb: 'Изучить',
      object3D: a.starChart,
      getWorldPosition: (t) => a.starChart.getWorldPosition(t),
      radius: 3.1,
      isAvailable: () => isOnLand() && story.isObservatoryUnlocked(),
      setHighlighted: (h) => observatoryArea.setHighlight('obs_star_chart', h),
      onInteract: () => {
        inspect('obs_star_chart', {
          id: 'obs_star_chart',
          title: 'Звёздная карта Нулевого Меридиана',
          subtitle: 'Зал звёздных карт · Ориентир Среднего кольца',
          category: 'navigation',
          body: [
            'На дубовом столе расстелена старинная звёздная планисфера, прижатая латунными грузиками. Поверх блёклой туши древних астрономов видны свежие проколы циркуля.',
            'Шесть знаков склонения опоясывают карту: I · Якорь, II · Фонарь, III · Киль, IV · Корона, V · Маяк, VI · Компас. Прямо над пунктирной линией «Илиар» двойным золотым кругом обведено четвёртое созвездие.',
          ],
          quote:
            '«II. СРЕДНЕЕ КОЛЬЦО (СКЛОНЕНИЕ): через шов Переписывания проходит только дуга IV · Корона — совмести указатель с четвёртым знаком.»',
        });
      },
    },

    // 4/7. Старый журнал наблюдений (Ground Hall Lectern — CLUE FOR INNER RING!)
    {
      id: 'obs_observation_log',
      label: 'Старый журнал наблюдений',
      actionVerb: 'Прочесть',
      object3D: a.observationLog,
      getWorldPosition: (t) => a.observationLog.getWorldPosition(t),
      radius: 3.1,
      isAvailable: () => isOnLand() && story.isObservatoryUnlocked(),
      setHighlighted: (h) => observatoryArea.setHighlight('obs_observation_log', h),
      onInteract: () => {
        inspect('obs_observation_log', {
          id: 'obs_observation_log',
          title: 'Старый журнал наблюдений Обсерватории',
          subtitle: 'Пюпитр смотрителя · Ориентир Внутреннего кольца',
          category: 'log',
          body: [
            'Толстая книга в обветшалом кожаном переплёте. Последние официальные страницы оборваны десять лет назад — при опечатывании башни, но на внутреннем форзаце знакомым твёрдым почерком дописана памятка настройки.',
            '«Если оставить внутреннее кольцо на чистом нуле, шестерни срывает магнитная аномалия бухты. Введи ту же восточную поправку, что уводит нактоуз брига „Меридиан“ — ровно +07°00′. Только тогда замок купола и ларь нижнего зала разомкнутся одновременно.»',
          ],
          quote:
            '«III. ВНУТРЕННЕЕ КОЛЬЦО (СДВИГ МЕРИДИАНА): установи восточную поправку +07°00′ — в унисон с компасом „Меридиана“.»',
        });
      },
    },

    // 5/7. Запечатанный ящик с документами (Ground Hall North Alcove — UNLOCKS STORY DISCOVERY AFTER PUZZLE!)
    {
      id: 'obs_sealed_box',
      label: 'Запечатанный ящик с документами',
      actionVerb: 'Осмотреть',
      object3D: a.sealedBox,
      getWorldPosition: (t) => a.sealedBox.getWorldPosition(t),
      radius: 3.2,
      isAvailable: () => isOnLand() && story.isObservatoryUnlocked(),
      setHighlighted: (h) => observatoryArea.setHighlight('obs_sealed_box', h),
      onInteract: () => {
        const snap = story.getSnapshot();
        if (!snap.observatoryPuzzleSolved) {
          inspect('obs_sealed_box', {
            id: 'obs_sealed_box',
            title: 'Запечатанный ящик с документами',
            subtitle: 'Северная ниша Зала звёздных карт · Заблокировано механизмом',
            category: 'artifact',
            body: [
              'Окованный латунью дубовый ящик намертво удерживается тяжёлым зубчатым засовом. От замка в каменную стену уходит тонкий медный привод — прямо наверх, к основанию механической астролябии под куполом.',
              'В щели под крышкой поблёскивает край свежего пергамента с сургучной лентой. Чтобы разомкнуть засов без повреждения документов, необходимо восстановить правильное положение трёх колец астролябии на верхней площадке.',
            ],
            quote: '«Засов связан с главной астролябией. Выставьте все три кольца на купольной площадке.»',
          });
        } else {
          // Story Discovery (Task 7 Section 7): Hidden Record of the Sixth Observer!
          story.markObservatoryHiddenRecordRead();
          bus.emit('audio:sfx', { effect: 'parchment' });
          bus.emit('interaction:inspect', {
            content: {
              id: 'obs_sealed_box_unlocked',
              title: 'Скрытая запись наблюдений · «Шестой наблюдатель»',
              subtitle: '29 октября · Через три месяца после официального закрытия башни',
              category: 'document',
              body: [
                'Засов ящика откинут приводом купола. Внутри, поверх старых бланков, лежит один аккуратно сложенный лист — чернила ещё хранят терпкий запах морской соли и масляной лампы.',
                'Дата наверху противоречит официальной хронике порта: «29 октября» — спустя три месяца после того, как портовая управа опечатала Обсерваторию, и всего за два дня до того, как «Меридиан» вошёл в бухту Кальдеры без капитана.',
                '«Сектор Илиара снова проступил на рассвете. Истинные координаты сдвига — 41°18′ с. ш., 07°00′ в. д. (“Точка сдвига за горизонтом Морвена”) — отсутствуют на всех современных картах Эйдора. Шестой наблюдатель снял углы по главному телескопу и перевёл кольца обратно в сбитое положение, чтобы скрыть ход прибора. Подпись отсутствует, но на оправе линзы оставлен знак, совпадающий с описью Эдриана Вейла.»',
                'Пока вы складывали лист, во дворе Обсерватории раздались неторопливые шаги — а на страницах «Атласа Нуля» от башни Кальдеры протянулась новая золотая линия визирования.',
              ],
              quote:
                '«29 октября, 04:18 · Илиар · 41°18′ с. ш., 07°00′ в. д. — Шестой наблюдатель был здесь за два дня до возвращения „Меридиана“.»',
            },
          });
        }
      },
    },

    // 6/7. Механическая астролябия (Upper Dome Deck Center — OPENS 3-RING PUZZLE MODAL!)
    {
      id: 'obs_astrolabe',
      label: 'Механическая астролябия',
      actionVerb: 'Настроить',
      object3D: a.astrolabe,
      getWorldPosition: (t) => a.astrolabe.getWorldPosition(t),
      radius: 3.4,
      isAvailable: () => isOnLand() && story.isObservatoryUnlocked(),
      setHighlighted: (h) => observatoryArea.setHighlight('obs_astrolabe', h),
      onInteract: () => {
        bus.emit('audio:sfx', { effect: 'gear_click' });
        bus.emit('observatory:openAstrolabe', {});
      },
    },

    // 7/7. Главный телескоп (Upper Dome Deck — BEFORE & AFTER PUZZLE STATES!)
    {
      id: 'obs_telescope',
      label: 'Главный телескоп',
      actionVerb: 'Осмотреть',
      object3D: a.telescope,
      getWorldPosition: (t) => a.telescope.getWorldPosition(t),
      radius: 3.4,
      isAvailable: () => isOnLand() && story.isObservatoryUnlocked(),
      setHighlighted: (h) => observatoryArea.setHighlight('obs_telescope', h),
      onInteract: () => {
        const snap = story.getSnapshot();
        if (!snap.observatoryPuzzleSolved) {
          inspect('obs_telescope', {
            id: 'obs_telescope',
            title: 'Главный рефрактор Старой Обсерватории',
            subtitle: 'Купольный зал · Ствол заблокирован задвижкой',
            category: 'navigation',
            body: [
              'Массивный латунный телескоп на зубчатой вилке опущен вниз и упирается в закрытый сектор медного купола. Направляющие шестерни недавно смазаны свежим маслом — механизм не ржавел десять лет, как уверяли в гавани.',
              'У самой оправы объектива тонким резцом выцарапан крошечный знак нулевого меридиана — точно такой же, какой вы видели в бумагах капитана Эдриана Вейла. Чтобы поднять трубу и раскрыть купол, нужно выставить три кольца главной астролябии рядом.',
            ],
            quote: '«Шестерни телескопа смазаны недавно — кто-то наводил его на горизонт уже после закрытия башни.»',
          });
        } else {
          inspect('obs_telescope', {
            id: 'obs_telescope_aligned',
            title: 'Главный телескоп · Наведение на Точку сдвига',
            subtitle: 'Купол открыт · Сектор 120° ЮВ · Поправка +07°00′',
            category: 'vista',
            body: [
              'Через распахнутые створки медного купола латунная труба смотрит далеко за восточный край залива, рассекая мягкий золотисто-бирюзовый луч над астролябией.',
              'В окуляре — поверх чистого горизонта Пролива Морвена — на долю секунды мерцает искажённый силуэт неведомого мыса у координат 41°18′ с. ш., 07°00′ в. д., словно берег, который ещё не решил, к какой эпохе принадлежит.',
            ],
            quote: '«За горизонтом Морвена дрожит контур берега, которого нет ни на одной современной карте.»',
          });
        }
      },
    },
  ];
}
