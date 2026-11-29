import i18n from "i18next";
import { initReactI18next } from "react-i18next";

const resources = {
  es: {
    translation: {
      nav: { market: "Mercado", coinflip: "Cara o Cruz", crash: "Crash", upgrade: "Mejorar", slots: "Tragamonedas", mines: "Minas", road: "Camino", balloon: "Globo", caza: "Caza Imperial", poker: "Poker Hold'em", roulette: "Ruleta", rewards: "Recompensas", signIn: "Ingresar", back: "Volver", liveDrop: "DROPS EN VIVO", claimBonus: "Reclamar Bono", noNotifications: "Sin notificaciones" },
      auth: { signInTitle: "Iniciá sesión en tu cuenta", email: "Correo electrónico", password: "Contraseña", forgot: "¿Olvidaste tu contraseña?", signIn: "Ingresar", orCreate: "O creá una cuenta", orLogin: "O iniciá sesión", nickname: "Usuario", signUp: "Registrarse", invalid: "Correo o contraseña inválidos." },
      ux: { xpToNext: "Te faltan {{xp}} XP para el nivel {{level}}", levelUp: "¡SUBISTE DE NIVEL!", levelReached: "Nivel {{level}} alcanzado", levelRewardReady: "Tu recompensa te espera:", claimReward: "Reclamar recompensa", missionDone: "Misión completada, reclamala en Recompensas", sessionReminder: "Llevás {{minutes}} minutos jugando. ¡Tomate un respiro si lo necesitás! 🧘", heroSubtitle: "Casino social con monedas virtuales. Jugá, subí de nivel y ganá recompensas todos los días.", heroSignup: "Registrate y recibí $700 gratis", heroPlayTitle: "Jugá ahora", heroPlayText: "Crash en vivo, ¿hasta dónde volás?", heroRewardsTitle: "Recompensas diarias", heroRewardsText: "Racha, misiones y bonos cada 15 min", heroLevelTitle: "Nivel {{level}}", heroLevelText: "{{pct}}% hacia el próximo nivel", heroLevelTitleGuest: "Subí de nivel", heroLevelTextGuest: "Cada apuesta suma XP y premios", badge_hot: "Hot", badge_live: "En vivo", badge_new: "Nuevo", tagCrash: "Retirate antes de que explote", tagSlot: "4 máquinas: Cascada 6×5, Video 5×3, Hold & Win y Clásico", tagMines: "Encontrá gemas, esquivá minas", tagCoin: "Cara o cruz contra todos", tagUpgrade: "Arriesgá tu ítem por uno mejor", tagRoad: "Arena en vivo con otros jugadores · hasta x54", tagBalloon: "Inflá el globo imperial antes de que reviente", tagCaza: "Carroza en vivo cazando lobos · Retiro 50% antes de que se rompa la cadena", tagPoker: "Mesa Texas Hold'em 6-Max en vivo + Bots Gladiadores", tagRoulette: "Ruleta Europea (0 único) · 97.3% RTP · sectores franceses" },
      home: { goToPage: "Ir a la página", leaderboard: "Clasificación", rank: "Puesto", name: "Nombre", winnings: "Ganancias", newCases: "NUEVAS CAJAS", ourGames: "NUESTROS JUEGOS", play: "Jugar" },
      banner: { crashTitle: "JUEGO CRASH", crashDesc: "¡No te quemes, volá alto! Probá tu suerte ahora.", upgradeTitle: "NUEVO JUEGO MEJORAR", upgradeDesc: "A lo grande o a casa. Probá tu suerte ahora." },
      rarity: { "1": "Común", "2": "Raro", "3": "Épico", "4": "Ultra Raro", "5": "Único" },
      upg: { selectUpgrade: "Seleccioná un ítem que quieras mejorar", selectObtain: "Seleccioná un ítem que quieras obtener", upgradeItems: "MEJORAR ÍTEMS", newest: "Más nuevos", oldest: "Más antiguos", rarityHL: "Rareza: de mayor a menor", rarityLH: "Rareza: de menor a mayor", page: "Página:", howItWorksTooltip: "Sacrificá uno o más ítems de tu inventario en la forja para intentar obtener una reliquia de mayor rareza. Cuanto más cercana sea la rareza de tu ofrenda a la del ítem deseado, mayor será tu probabilidad de éxito.", yourOffer: "Tu Ofrenda", desiredRelic: "Reliquia Deseada", chance: "Probabilidad" },
      market: { marketplace: "MERCADO", sellItem: "Vender un ítem", announced: "publicados", startingAt: "Desde", itemListings: "Publicaciones del ítem", noListings: "No hay publicaciones para este ítem.", searchByName: "Buscar por nombre", rarity: "Rareza", sortBy: "Ordenar por", price: "Precio", ascending: "Ascendente", descending: "Descendente", sellItemTitle: "Vender un ítem", priceInKP: "Precio en $", sellItemBtn: "Vender ítem", confirmPurchase: "Confirmar compra", cancel: "Cancelar", confirm: "Confirmar", confirmBuy: "¿Seguro que querés comprar {{name}} por {{price}} $?", mostRecent: "Más recientes", oldestFirst: "Más antiguos", mostRareFirst: "De mayor rareza", mostCommonFirst: "De menor rareza" },
      profile: { noItems: "Sin ítems", itsYou: "¡Sos vos!", walletBalance: "Saldo en Billetera", weeklyWinnings: "Ganancias Semanales", nextBonus: "Próximo Bono", noItemPinned: "Ningún ítem fijado", levelExplorer: "Explorador Nivel {{level}}" },
      toast: { loginAgain: "Iniciá sesión de nuevo, por favor", insufficientFunds: "Saldo insuficiente", connError: "Error al conectar con el servidor", purchaseSuccess: "¡Compra exitosa!", priceRange: "El precio debe estar entre 0 y 1.000.000", itemListed: "¡Ítem publicado para la venta!" },
      mines: {
        title: "MINAS", mines: "Minas", bet: "Apuesta", start: "Empezar partida", cashout: "Retirar",
        next: "Próximo", boom: "¡BOOM! Perdiste la apuesta", cashedOut: "Retiraste", resume: "Partida en curso recuperada",
        pickTile: "Elegí una casilla para empezar", fairness: "Hash de la ronda (provably fair)", seed: "Seed revelada"
      },
      road: {
        title: "Camino del Gladiador", difficulty: "Dificultad", start: "Entrar a la Arena",
        advance: "Avanzar", advanceFirst: "Avanzá un paso para retirar",
        cashedOut: "Retiraste", victory: "¡COFRE IMPERIAL!", burned: "¡TRAMPA DE FUEGO!",
        resume: "Partida de Camino del Gladiador recuperada"
      },
      rewards: {
        title: "RECOMPENSAS", daily: "Bono diario", day: "Día", claim: "Reclamar", claimed: "Reclamado",
        nextBonusIn: "Próximo bono en {{time}}", bonusAvailable: "¡Bono disponible ahora!",
        streakDesc: "Volvé todos los días para que el bono crezca. Si faltás un día, la racha vuelve a empezar.",
        missions: "Misiones del día", missionsDesc: "Se renuevan todos los días. Completalas jugando.",
        levelTitle: "Recompensas por nivel", levelDesc: "Cada nivel que subís te paga fichas. Nivel actual:",
        nothingPending: "Nada pendiente por ahora, ¡seguí jugando!", claimedToday: "Ya reclamaste hoy, volvé mañana",
        missionComplete: "¡Misión completada!",
        m_bet_total: "Apostá ${{target}} en total",
        m_case_open: "Abrí {{target}} cajas",
        m_crash_2x: "Cobrá {{target}} rondas de Crash en 2x o más",
        m_coinflip_win: "Ganá {{target}} veces en Cara o Cruz",
        m_slot_win: "Ganá {{target}} tiradas en Tragamonedas",
        m_mines_cashout: "Retirá {{target}} partidas de Minas (apuesta mín. $50, 1.25x+)",
        m_road_cashout: "Retirá {{target}} partidas de Camino del Gladiador (apuesta mín. $50, 1.25x+)",
        m_upgrade_try: "Intentá {{target}} mejoras de ítems"
      },
      games: {
        multiplier: "Multiplicador:", gameHistory: "Historial:", totalBets: "Apuestas totales", user: "Usuario",
        bet: "Apuesta", payout: "Pago", profit: "Ganancia", placeBetValue: "Ingresá el valor de la apuesta",
        placeBet: "Apostar", cashOut: "Retirar", youreIn: "¡Estás dentro!", waitNextRound: "Esperá la próxima ronda",
        maxBet: "La apuesta máxima es $50.000", notEnough: "Saldo insuficiente", cashedOutAt: "Retiraste en", enterGame: "Entrar al juego",
        chooseSide: "Elegí un lado", heads: "Cara", tails: "Cruz", spinning: "Girando...", nextGameIn: "Próximo juego en:",
        loading: "Cargando...", upgrade: "Mejorar", upgradeSuccess: "¡Mejora exitosa!", upgradeFailed: "Mejora fallida",
        inventory: "Inventario", clearCase: "Limpiar caja", searchItems: "Buscar ítems...", allRarities: "Todas las rarezas",
        noItems: "No se encontraron ítems", getOneItem: "Conseguí un ítem", clear: "Limpiar", rarity: "Rareza", signInToPlay: "Iniciá sesión para jugar",
        howItWorks: "¿Cómo funciona?", spin: "Girar", autoCashout: "Retiro automático (x)", openCase: "Abrir caja - ", itemsInCase: "Ítems en esta caja",
        crashed: "Explotó", success: "¡Éxito!", won: "Ganaste ", goodLuck: "¡Buena suerte!", balance: "Saldo", wins: "Ganancias",
        paysX2: "Paga x2", landedOn: "¡Salió {{side}}!", youLost: "Esta vez no", noBetsYet: "Todavía no hay apuestas", lastResults: "Últimos resultados"
      },
      notif: {
        awardTitle: "Premio - {{place}}º puesto",
        awardContent: "¡Ganaste ${{amount}} por quedar en el top 3 del ranking!",
        friendRequestTitle: "Solicitud de amistad",
        friendRequestContent: "{{user}} te envió una solicitud de amistad",
        friendAcceptedTitle: "Solicitud de amistad aceptada",
        friendAcceptedContent: "{{user}} aceptó tu solicitud de amistad",
        itemSoldTitle: "Ítem vendido",
        itemSoldContent: "Tu {{item}} se vendió por ${{price}}",
        itemSoldFee: " (recibiste ${{payout}} después de la comisión del {{fee}}% del mercado)"
      },
      footer: {
        main: "Principal", howToPlay: "Cómo jugar", aboutMarket: "Sobre el mercado", howGamesWork: "Cómo funcionan los juegos",
        aboutUs: "Sobre nosotros", termsPrivacy: "Privacidad", userAgreement: "Acuerdo de usuario", artists: "Artistas",
        games: "Juegos", support: "Soporte", contactUs: "Contáctanos", faq: "Preguntas frecuentes", paymentForms: "Métodos de pago"
      }
    }
  },
  en: {
    translation: {
      nav: { market: "Market", coinflip: "Coin Flip", crash: "Crash", upgrade: "Upgrade", slots: "Slots", mines: "Mines", road: "Road", balloon: "Balloon", caza: "Imperial Hunt", poker: "Texas Hold'em", roulette: "Roulette", rewards: "Rewards", signIn: "Sign In", back: "Back", liveDrop: "LIVE DROP", claimBonus: "Claim Bonus", noNotifications: "No notifications" },
      auth: { signInTitle: "Sign in to your account", email: "Email address", password: "Password", forgot: "Forgot your password?", signIn: "Sign in", orCreate: "Or create an account", orLogin: "Or Login", nickname: "Nickname", signUp: "Sign up", invalid: "Invalid email or password." },
      ux: { xpToNext: "{{xp}} XP left to reach level {{level}}", levelUp: "LEVEL UP!", levelReached: "Level {{level}} reached", levelRewardReady: "Your reward is waiting:", claimReward: "Claim reward", missionDone: "Mission complete, claim it in Rewards", sessionReminder: "You have been playing for {{minutes}} minutes. Take a break if you need one! 🧘", heroSubtitle: "Social casino with virtual coins. Play, level up and earn rewards every day.", heroSignup: "Sign up and get $700 free", heroPlayTitle: "Play now", heroPlayText: "Live Crash, how high will you fly?", heroRewardsTitle: "Daily rewards", heroRewardsText: "Streaks, missions and bonus every 15 min", heroLevelTitle: "Level {{level}}", heroLevelText: "{{pct}}% to the next level", heroLevelTitleGuest: "Level up", heroLevelTextGuest: "Every bet earns XP and prizes", badge_hot: "Hot", badge_live: "Live", badge_new: "New", tagCrash: "Cash out before it explodes", tagSlot: "4 machines: 6×5 Cascade, 5×3 Video, Hold & Win & Classic", tagMines: "Find gems, dodge mines", tagCoin: "Heads or tails against everyone", tagUpgrade: "Risk your item for a better one", tagRoad: "Live arena with other players · up to x54", tagBalloon: "Inflate the imperial balloon before it pops", tagCaza: "Live chariot wolf hunt · 50% cashout before the golden chain snaps", tagPoker: "Live 6-Max Texas Hold'em table + instant Gladiator Bots", tagRoulette: "Single-Zero European Roulette · 97.3% RTP · French sectors" },
      home: { goToPage: "Go to page", leaderboard: "Leaderboard", rank: "Rank", name: "Name", winnings: "Winnings", newCases: "NEW CASES", ourGames: "OUR GAMES", play: "Play" },
      banner: { crashTitle: "CRASH GAME", crashDesc: "Don't burn, fly high! Try your luck now!", upgradeTitle: "NEW UPGRADE GAME", upgradeDesc: "Go big or go home. Try your luck now!" },
      rarity: { "1": "Common", "2": "Rare", "3": "Epic", "4": "Ultra Rare", "5": "Unique" },
      upg: { selectUpgrade: "Select an item that you want to upgrade", selectObtain: "Select an item that you want to obtain", upgradeItems: "UPGRADE ITEMS", newest: "Newest", oldest: "Oldest", rarityHL: "Rarity: high to low", rarityLH: "Rarity: low to high", page: "Page:", howItWorksTooltip: "Sacrifice one or more items from your inventory in the forge for a chance to obtain a rarer relic. The closer your offering's rarity is to the target item, the higher your chance of success.", yourOffer: "Your Offering", desiredRelic: "Target Relic", chance: "Success Chance" },
      market: { marketplace: "Marketplace", sellItem: "Sell an item", announced: "announced", startingAt: "Starting at", itemListings: "Item Listings", noListings: "There are no listings for this item.", searchByName: "Search by name", rarity: "Rarity", sortBy: "Sort By", price: "Price", ascending: "Ascending", descending: "Descending", sellItemTitle: "Sell an Item", priceInKP: "Price in $", sellItemBtn: "Sell Item", confirmPurchase: "Confirm Purchase", cancel: "Cancel", confirm: "Confirm", confirmBuy: "Are you sure you want to buy {{name}} for {{price}} $?", mostRecent: "Most Recent", oldestFirst: "Oldest First", mostRareFirst: "Most Rare First", mostCommonFirst: "Most Common First" },
      profile: { noItems: "No items", itsYou: "It's you!", walletBalance: "Wallet Balance", weeklyWinnings: "Weekly Winnings", nextBonus: "Next Bonus", noItemPinned: "No item pinned", levelExplorer: "Level {{level}} Explorer" },
      toast: { loginAgain: "Please, login again", insufficientFunds: "Insufficient funds", connError: "Error while connecting to the server", purchaseSuccess: "Purchase successful!", priceRange: "Price must be between 0 and 1.000.000", itemListed: "Item listed for sale!" },
      mines: {
        title: "MINES", mines: "Mines", bet: "Bet", start: "Start game", cashout: "Cash Out",
        next: "Next", boom: "BOOM! You lost your bet", cashedOut: "Cashed out", resume: "Active game resumed",
        pickTile: "Pick a tile to start", fairness: "Round hash (provably fair)", seed: "Revealed seed"
      },
      road: {
        title: "Gladiator Road", difficulty: "Difficulty", start: "Enter the Arena",
        advance: "Advance", advanceFirst: "Take 1 step to cash out",
        cashedOut: "Cashed out", victory: "IMPERIAL CHEST!", burned: "FIRE TRAP!",
        resume: "Active Gladiator Road run resumed"
      },
      rewards: {
        title: "REWARDS", daily: "Daily bonus", day: "Day", claim: "Claim", claimed: "Claimed",
        nextBonusIn: "Next bonus in {{time}}", bonusAvailable: "Bonus available now!",
        streakDesc: "Come back every day and the bonus grows. Miss a day and the streak resets.",
        missions: "Daily missions", missionsDesc: "New missions every day. Complete them by playing.",
        levelTitle: "Level rewards", levelDesc: "Every level you gain pays out. Current level:",
        nothingPending: "Nothing pending right now, keep playing!", claimedToday: "Already claimed today, come back tomorrow",
        missionComplete: "Mission complete!",
        m_bet_total: "Wager ${{target}} in total",
        m_case_open: "Open {{target}} cases",
        m_crash_2x: "Cash out {{target}} Crash rounds at 2x or more",
        m_coinflip_win: "Win {{target}} Coin Flips",
        m_slot_win: "Win {{target}} slot spins",
        m_mines_cashout: "Cash out {{target}} Mines games ($50+ bet, 1.25x+)",
        m_road_cashout: "Cash out {{target}} Gladiator Road runs ($50+ bet, 1.25x+)",
        m_upgrade_try: "Attempt {{target}} item upgrades"
      },
      games: {
        multiplier: "Multiplier:", gameHistory: "Game History:", totalBets: "Total Bets", user: "User",
        bet: "Bet", payout: "Payout", profit: "Profit", placeBetValue: "Place the bet value",
        placeBet: "Place Bet", cashOut: "Cash Out", youreIn: "You're in!", waitNextRound: "Wait for next round",
        maxBet: "Max bet is $50,000", notEnough: "Not enough money", cashedOutAt: "Cashed Out at", enterGame: "Enter the Game",
        chooseSide: "Choose a side", heads: "Heads", tails: "Tails", spinning: "Spinning...", nextGameIn: "Next game in:",
        loading: "Loading...", upgrade: "Upgrade", upgradeSuccess: "Upgrade Success", upgradeFailed: "Upgrade Failed",
        inventory: "Inventory", clearCase: "Clear case", searchItems: "Search items...", allRarities: "All rarities",
        noItems: "No items found", getOneItem: "Get one Item", clear: "Clear", rarity: "Rarity", signInToPlay: "Sign in to play",
        howItWorks: "How it works?", spin: "Spin", autoCashout: "Auto cash out (x)", openCase: "Open case - ", itemsInCase: "Items in this case",
        crashed: "Crashed", success: "Success!", won: "Won ", goodLuck: "Good Luck!", balance: "Balance", wins: "Wins",
        paysX2: "Pays x2", landedOn: "{{side}}!", youLost: "Not this time", noBetsYet: "No bets yet", lastResults: "Last results"
      },
      notif: {
        awardTitle: "Award - {{place}} place",
        awardContent: "You have been awarded ${{amount}} for being in the top 3 on the leaderboard!",
        friendRequestTitle: "Friend request",
        friendRequestContent: "{{user}} sent you a friend request",
        friendAcceptedTitle: "Friend request accepted",
        friendAcceptedContent: "{{user}} accepted your friend request",
        itemSoldTitle: "Item Sold",
        itemSoldContent: "Your {{item}} has been sold for ${{price}}",
        itemSoldFee: " (you received ${{payout}} after the {{fee}}% market fee)"
      },
      footer: {
        main: "Main", howToPlay: "How to play", aboutMarket: "About the market", howGamesWork: "How games work",
        aboutUs: "About us", termsPrivacy: "Terms of Privacy", userAgreement: "User Agreement", artists: "Artists",
        games: "Games", support: "Support", contactUs: "Contact Us", faq: "FAQ", paymentForms: "Payment Methods"
      }
    }
  }
};

let saved = "es";
try { saved = localStorage.getItem("lang") || "es"; } catch (e) { saved = "es"; }

i18n.use(initReactI18next).init({ resources, lng: saved, fallbackLng: "es", interpolation: { escapeValue: false } });

export default i18n;

