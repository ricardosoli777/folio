export type Locale = 'pt-BR' | 'en';

const LOCALE_STORAGE_KEY = 'folio.locale.v1';

const PT_BR = {
  appTitle: 'Folio — Leitor Offline de Documentos',
  brandName: 'Folio',
  langLabel: 'Idioma',
  langPt: 'Português (BR)',
  langEn: 'English',

  // Header & Actions
  openPdf: 'Adicionar',
  openPdfAria: 'Adicionar PDF, XML, Word ou Excel',
  installApp: 'Instalar App',
  installAppTitle: 'Baixar e definir como leitor no celular ou PC',
  paperButton: 'Papel',
  paperButtonAria: 'Configurações de papel e fonte',
  aaButton: 'Aa',
  aaButtonTitle: 'Fonte, tamanho da letra e cor do papel',
  backLibrary: 'Biblioteca',
  backLibraryTitle: 'Voltar para sua biblioteca',
  sidebarTitle: 'Sumário, páginas e marcadores',
  searchTitle: 'Buscar no documento (Ctrl+F)',
  markStoppedTitle: 'Marcar página onde parei (B)',
  markStoppedActiveTitle: 'Página marcada como onde você parou (clique para atualizar)',
  fullscreenTitle: 'Tela cheia (F)',
  focusToggleHint: 'Toque no centro para mostrar ou ocultar os controles',

  // Redesigned Library / Main Screen
  libraryTitle: 'Seus arquivos com conforto de livro físico no PC e no celular.',
  librarySubtitleEmpty:
    'PDFs, notas fiscais (XML), textos Word e planilhas Excel em papel confortável — salvos offline neste aparelho.',
  librarySearchPlaceholder: 'Buscar por nome ou nota...',
  chooseDocBtn: 'Escolher arquivos',
  trySampleBtn: 'Abrir livro de exemplo',
  supportedFormatsNote: 'PDF · EPUB · XML / NF-e · Word (.docx) · Excel (.xlsx, .xls, .csv)',
  driveFooterHint:
    'Conecte o app no seu Google Drive para economizar espaço no seu aparelho.',
  cardContinueBtn: 'Continuar',
  cardContinuePageBtn: 'Continuar · Pág. {page}',
  cardReadBtn: 'Ler',
  cardOpenBtn: 'Abrir',
  cardStoppedAt: 'Parou na pág. {page} de {total}',

  continueSectionLabel: 'Continuar leitura',
  readingNowLabel: 'Lendo agora',
  continueReadingCta: 'Continuar leitura',
  continueNotice: 'Você parou na página {page} de {total} ({pct}%)',
  continueMarkedNotice: 'Marcado na página {page} de {total} ({pct}%)',
  continueDocNotice: 'Aberto recentemente · {subtitle}',
  continueBtn: 'Continuar',

  // Google Drive Sync
  driveBtn: 'Drive',
  driveConnected: 'Drive ativo',
  driveSyncing: 'Sincronizando...',
  driveModalTitle: 'Backup automático no Google Drive',
  driveModalDesc:
    'Cada pessoa conecta a própria conta Google. Seus arquivos ficam salvos na pasta privada "Folio" do seu Drive (15 GB grátis) e sincronizam entre PC, Android e iPhone — mantendo cópia offline no aparelho.',
  driveConnectBtn: 'Conectar Google Drive',
  driveSyncNowBtn: 'Sincronizar agora',
  driveDisconnectBtn: 'Desconectar',
  driveClientIdLabel: 'Google OAuth Client ID',
  driveClientIdPlaceholder: 'xxxxxxxx.apps.googleusercontent.com',
  driveClientIdHint:
    'Cole aqui o ID do cliente OAuth (Aplicativo da Web) do Google Cloud com a Google Drive API ativa e a URL do seu app em Origens JavaScript autorizadas.',
  driveSyncedToast: 'Sincronizado com o Drive ({down} baixados, {up} enviados).',
  driveUploadedToast: 'Salvo no Google Drive.',
  driveNeedClientIdToast: 'Informe o Google OAuth Client ID para conectar.',
  driveErrorToast: 'Não foi possível conectar ao Google Drive.',
  driveSyncedBadge: 'Drive',

  // Category Tabs
  tabAll: 'Todos',
  tabPdf: 'PDF',
  tabXml: 'XML / NF-e',
  tabWord: 'Word',
  tabExcel: 'Excel',
  tabEpub: 'EPUB',

  shelfTitle: 'Sua Biblioteca Offline',
  shelfEmptyTitle: 'Nenhum documento salvo ainda',
  shelfEmptyDesc:
    'Adicione PDFs, notas fiscais em XML, arquivos Word ou planilhas Excel. Eles ficam guardados no aparelho com capa e leitura offline.',
  shelfEmptyTab: 'Nenhum arquivo nesta categoria ainda.',
  shelfEmptySearch: 'Nenhum documento encontrado para "{query}".',
  shelfCountOne: '1 documento salvo offline (IndexedDB)',
  shelfCountMany: '{count} documentos salvos offline (IndexedDB)',
  pageProgressPill: 'Pág. {page}/{total}',
  markedPill: 'Onde parei',
  removeBookTitle: 'Remover da biblioteca',
  removeBookConfirm: 'Remover "{name}" dos arquivos salvos deste aparelho?',
  removeBookConfirmDrive: 'Remover "{name}" deste aparelho e também do Google Drive?',
  bookRemovedToast: '"{name}" removido da biblioteca.',
  bookRemovedDriveToast: '"{name}" removido deste aparelho e do Google Drive.',
  bookArchivedToast: '"{name}" salvo na sua biblioteca offline.',
  unsupportedFormatToast: 'Formato não suportado. Use PDF, XML, DOCX, XLSX, XLS ou CSV.',

  // Resume banner inside reader
  resumeBannerText: 'Você parou na página {page}',
  resumeBannerMarkedText: 'Você marcou a página {page} onde parou',
  resumeGoFirst: 'Ir p/ pág. 1',
  resumeDismiss: 'OK',
  markedToast: 'Página {page} marcada como onde você parou.',
  unmarkedToast: 'Marcação da página {page} removida.',

  // Reader Engine & Controls
  modeReflow: 'Texto',
  modePdf: 'PDF',
  modeReflowFull: 'Texto Fluido (ajustável)',
  modePdfFull: 'PDF Original',
  viewScroll: 'Rolagem',
  viewSingle: 'Página',
  viewSpread: 'Livro (2 pág.)',
  spreadNote: 'O modo Livro (2 páginas) fica disponível em telas com 900px ou mais.',
  prevPage: 'Anterior',
  nextPage: 'Próxima',
  prevPageAria: 'Página anterior',
  nextPageAria: 'Próxima página',
  zoomFitWidth: 'Largura',
  zoomFitPage: 'Página',
  zoomOutAria: 'Diminuir zoom',
  zoomInAria: 'Aumentar zoom',
  pageWatermark: 'Pág. {page} de {total} · {pct}%',
  pageLeafWatermark: 'Pág. {page} ({leaf}/{leaves}) de {total} · {pct}%',
  pageDivider: 'Página {page}',
  jumpPrompt: 'Ir para qual página? (1 a {total})',
  imagePageNotice: 'Página com arte/imagem renderizada em papel de livro.',
  emptyPageText: 'Esta página não possui texto extraível.',
  switchToPdfBtn: 'Ver em PDF Original',

  // XML & NF-e Viewer
  nfeBadge: 'Nota Fiscal Eletrônica',
  nfceBadge: 'NFC-e Consumidor',
  xmlBadge: 'Documento XML',
  nfeSummaryTab: 'Resumo NF-e',
  xmlTreeTab: 'Estrutura',
  xmlRawTab: 'XML Formatado',
  xmlFilterPlaceholder: 'Filtrar tags ou texto no XML...',
  nfeIssuer: 'Emitente',
  nfeRecipient: 'Destinatário',
  nfeAccessKey: 'Chave de Acesso',
  nfeCopyKey: 'Copiar chave',
  nfeCopied: 'Chave copiada!',
  nfeItems: 'Itens / Produtos ({count})',
  nfeTotals: 'Totais da Nota',
  nfeNumber: 'Número / Série',
  nfeIssueDate: 'Emissão',
  nfeOperation: 'Natureza da Operação',
  nfeTotalValue: 'Valor Total',
  nfeProductsTotal: 'Produtos',
  nfeDiscount: 'Desconto',
  nfeFreight: 'Frete',
  nfeTaxes: 'Tributos / ICMS',
  nfeQty: 'Qtd',
  nfeUnitPrice: 'Unit.',
  nfeItemTotal: 'Total',
  nfeProductDesc: 'Descrição',
  nfeNotInformed: 'Não informado',

  // Excel Viewer
  excelFilterPlaceholder: 'Filtrar linhas nesta planilha...',
  excelRowsCount: '{shown} de {total} linhas',
  excelSheetCount: '{count} planilhas',
  excelSingleSheet: '1 planilha',
  excelEmptySheet: 'Esta planilha está vazia.',

  // Word Viewer
  wordDocSubtitle: 'Documento Word',
  wordEmptyDoc: 'Não foi possível extrair texto deste documento Word.',

  // Appearance Sheet
  appearanceTitle: 'Fonte & Papel',
  appearanceSubtitle: 'Personalize letras, fonte e cor da folha',
  sectionMode: 'Modo de Exibição',
  sectionFontSize: 'Tamanho da Letra',
  fontSizePresetNormal: 'Normal',
  fontSizePresetLarge: 'Grande',
  fontSizePresetExtra: 'Maior',
  sectionFontFamily: 'Tipo de Fonte (Offline)',
  sectionPaperColor: 'Cor da Folha',
  sectionFineTune: 'Conforto Fino',
  warmthLabel: 'Calor da folha',
  brightnessLabel: 'Brilho',
  contrastLabel: 'Contraste da tinta',
  textureLabel: 'Textura sutil de fibra do papel',
  lineHeightLabel: 'Espaçamento entre linhas',
  resetAppearance: 'Restaurar padrão Papel Pólen',

  // Font subtitles
  fontLiterataSub: 'Livro digital',
  fontGaramondSub: 'Clássica impressa',
  fontInterSub: 'Limpa moderna',
  fontAtkinsonSub: 'Alta legibilidade',

  // Themes
  themePolenName: 'Papel Pólen',
  themePolenSub: 'Kindle quente sem brilho',
  themeMarfimName: 'Creme Suave',
  themeMarfimSub: 'Claro fosco e descansado',
  themeSepiaName: 'Sépia Kindle',
  themeSepiaSub: 'Folha amarelada suave',
  themeEinkName: 'Kindle E-Ink',
  themeEinkSub: 'Tinta eletrônica fosca',
  themeNoturnoName: 'Noturno Kindle',
  themeNoturnoSub: 'Escuro fosco sem luz azul',
  themeOriginalName: 'Folha Clara',
  themeOriginalSub: 'Tom neutro sem ofuscar',

  // Sidebar
  tabOutline: 'Sumário',
  tabThumbs: 'Páginas',
  tabBookmarks: 'Marcadores',
  outlineEmpty: 'Este documento não possui índice de capítulos.',
  bookmarksEmpty: 'Nenhum marcador salvo ainda. Toque no ícone de fita para marcar onde parou.',
  bookmarkStoppedBadge: 'Onde parei',
  bookmarkPageLabel: 'Página {page}',
  removeBookmarkAria: 'Remover marcador',

  // Search
  searchPlaceholder: 'Buscar palavra ou trecho...',
  searchPromptHint: 'Digite ao menos 2 letras para buscar.',
  searchScanning: 'Analisando página {page} de {total}...',
  searchNone: 'Nenhum resultado encontrado.',
  searchCount: '{current}/{total}',

  // Drop Overlay & Install Modal
  dropOverlayTitle: 'Solte os documentos aqui',
  dropOverlayDesc: 'PDF, XML/NF-e, Word e Excel serão salvos offline no aparelho',
  installModalTitle: 'Instalar & Abrir Documentos no Celular ou PC',
  installAndroidTitle: 'Android (Chrome / Edge)',
  installAndroidSteps:
    'Se abriu pelo WhatsApp, toque em ⋮ → "Abrir no Chrome" e depois em ⋮ → "Instalar aplicativo". O livro já ficará salvo offline dentro do seu Folio.',
  installIosTitle: 'iPhone / iPad (Safari)',
  installIosSteps:
    'Se abriu pelo WhatsApp, abra este link no Safari → toque em Compartilhar (quadrado com seta) → "Adicionar à Tela de Início".',
  installPcTitle: 'Computador (Chrome / Edge)',
  installPcSteps:
    'Clique no ícone de instalação na barra de endereços. Depois, você pode clicar com o botão direito em arquivos .pdf, .xml, .docx ou .xlsx → Abrir com → Folio (e marcar como padrão).',
  installOfflineNote:
    'Tudo fica salvo localmente no IndexedDB de cada aparelho e funciona 100% offline.',
  closeLabel: 'Fechar',

  // Local Translation
  sectionTranslate: 'Tradução Local (EN → PT-BR)',
  translateLiveLabel: 'Traduzir ao ler (rápido no celular)',
  translateLivePageToast: 'Traduzindo pág. {page}...',
  translateLiveOnToast: 'Tradução ao ler ativada (próxima página pré-carrega sozinha).',
  translateLiveOffToast: 'Voltando ao texto original.',
  translateBlockedByBilingualToast:
    'Modo bilíngue ativo: o texto fica original na tela e só o áudio é traduzido. Desligue o Modo bilíngue para traduzir a página.',
  translateBtn: 'Gerar PDF completo em PT-BR',
  translateHint:
    'Roda 100% local no navegador (sem chave de API) e salva uma cópia traduzida na biblioteca.',
  translatePreparing: 'Preparando tradutor local...',
  translateDownloading: 'Baixando pacote de idioma ({pct}%)...',
  translateExtracting: 'Lendo páginas ({done}/{total})...',
  translateRunning: 'Traduzindo ({done}/{total} blocos · {pct}%)...',
  translateBuildingPdf: 'Gerando livro em PT-BR...',
  translateCancelBtn: 'Cancelar',
  translateDoneToast: 'Tradução concluída! "{name}" salvo na biblioteca.',
  translateEmptyToast: 'Não foi possível extrair texto deste documento (PDF escaneado/imagem).',
  translateCancelledToast: 'Tradução cancelada.',
  translateErrorToast: 'Não foi possível traduzir neste navegador. Tente novamente no Chrome.',

  // Direct Book Sharing
  shareBookTitle: 'Compartilhar livro',
  shareBookBtn: 'Compartilhar link deste livro',
  saveSharedBookBtn: 'Salvar no meu Folio',
  sharedInstallBtn: 'Baixar App',
  sharedInstallSheetBtn: 'Baixar App no celular',
  sharedInstallTitle: 'Baixar o aplicativo Folio no celular',
  sharePreparingToast: 'Gerando link do livro...',
  shareCopiedToast: 'Link do livro copiado! Quem abrir verá só este livro.',
  shareNeedDriveToast: 'Conecte seu Google Drive para gerar um link direto deste livro.',
  shareErrorToast: 'Não foi possível gerar o link agora. Verifique sua conexão.',
  shareMessageText: 'Abra "{name}" no Folio:',
  shareLoadingText: 'Abrindo livro compartilhado...',
  shareLoadErrorText: 'Este livro compartilhado não está mais disponível ou o link expirou.',
  shareOpenFolioBtn: 'Abrir o Folio',
  shareSavedToast: '"{name}" salvo na sua biblioteca offline!',
  quickSaveBtn: 'Salvar no Folio',
  quickSaveBtnTitle: 'Salvar este documento na biblioteca offline e no Google Drive',
  quickOpenedToast: 'Leitura rápida (não salvo na biblioteca).',

  // Text-to-Speech Audio Reader
  ttsBtnTitle: 'Ouvir livro em áudio',
  ttsPlayingToast: 'Lendo em áudio...',
  ttsPausedToast: 'Áudio pausado.',
  ttsEndedToast: 'Fim do documento em áudio.',
  ttsUnsupportedToast: 'Leitura em voz alta não disponível neste navegador.',
  ttsEmptyToast: 'Não há texto legível nesta página para narrar.',
  ttsSectionLabel: 'Leitura em Áudio (Voz)',
  ttsVoiceLabel: 'Voz',
  ttsVoiceDefault: 'Padrão do aparelho (PT-BR)',
  ttsSpeedLabel: 'Velocidade',
  ttsPlayBtn: 'Ouvir',
  ttsLoadingBtn: 'Carregando...',
  ttsPauseBtn: 'Pausar',
  ttsStopBtn: 'Parar',
  ttsGroupNeural: 'Neural Integrada (Grátis)',
  ttsGroupOpenAi: 'OpenAI Neural (Chave API)',
  ttsGroupOffline: 'Offline (Aparelho)',
  ttsOpenAiToggleLabel: 'Usar voz neural da OpenAI (TTS)',
  ttsOpenAiToggleHint: 'Desligado: usa gratuitamente a voz neural integrada (Edge TTS).',
  ttsOpenAiNeedKeyToast: 'Salve sua chave da OpenAI acima para ativar a voz neural da OpenAI.',
  ttsOpenAiNeedOpenAiKeyToast:
    'Para a voz neural da OpenAI, use uma chave da OpenAI (sk-...). A voz neural gratuita já está ativa!',
  ttsOpenAiEnabledToast: 'Voz neural da OpenAI ativada.',
  ttsOpenAiDisabledToast: 'Voltando para a voz neural gratuita integrada.',
  ttsFallbackOfflineToast: 'Sem rede para voz neural — continuando com voz offline.',
  ttsOpenAiKeyInvalidToast: 'Chave OpenAI inválida para áudio — usando voz neural integrada.',
  ttsOpenAiFallbackToast: 'OpenAI TTS indisponível agora — usando voz neural integrada.',
  ttsBilingualLabel: 'Modo bilíngue (áudio traduzido)',
  ttsBilingualOff: 'Desligado',
  ttsBilingualHint:
    'Mantém o texto original na tela enquanto narra o áudio traduzido (EN → PT ou PT → EN).',
  ttsBilingualEnPtToast: 'Modo bilíngue ativado: texto em inglês → áudio em PT-BR.',
  ttsBilingualPtEnToast: 'Modo bilíngue ativado: texto em português → áudio em inglês.',
  ttsBilingualOffToast: 'Modo bilíngue desligado (áudio no idioma do livro).',
  ttsBilingualPreparingToast: 'Preparando tradutor local para o modo bilíngue...',

  // AI Passage Explainer
  aiExplainBtnTitle: 'Explicar trecho ou página com IA',
  aiExplainSelectionBtn: 'Explicar trecho',
  aiExplainPageBtn: 'Explicar esta página com IA',
  aiPanelTitle: 'Explicar com IA',
  aiPanelSubtitle: 'Explicação clara sem sair da leitura',
  aiModeExplain: 'Explicar',
  aiModeSimplify: 'Simplificar',
  aiModeSummary: 'Resumir',
  aiQuestionPlaceholder: 'Converse ou pergunte sobre este trecho...',
  aiAskBtn: 'Perguntar',
  aiMicBtnTitle: 'Falar pergunta por voz (microfone)',
  aiMicListeningText: 'Ouvindo... pode pausar para pensar e clique em Perguntar quando terminar',
  aiMicUnsupportedToast: 'Seu navegador não suporta ditado por voz. Use Chrome ou Edge.',
  aiMicDeniedToast: 'Permita o acesso ao microfone no navegador para conversar por voz.',
  aiMicNoSpeechToast: 'Não ouvi nada. Toque no microfone e fale novamente.',
  aiMicNoMicToast: 'Nenhum microfone detectado neste aparelho.',
  aiMicErrorToast: 'Não foi possível usar o microfone agora. Tente novamente.',
  aiVoicePlaceholder: 'Pergunte ou use o microfone para conversar...',
  aiLoadingText: 'Lendo o trecho e preparando a explicação...',
  aiNeedKeyHint:
    'Dono do Folio: toque em Entrar com Google abaixo para liberar sua chave da Vercel. Outros usuários: cole sua chave OpenRouter (sk-or-...) ou OpenAI (sk-...).',
  aiGoogleConnectBtn: 'Entrar com Google (dono do Folio)',
  aiOwnerUnlockedToast: 'Conta Google autorizada! IA da Vercel liberada por 180 dias.',
  aiOwnerNotAllowedToast: 'Essa conta Google não é a autorizada no servidor. Entre com o e-mail configurado.',
  aiNeedAuthToSendToast: 'Clique em "Entrar com Google" acima (ou salve uma chave) para enviar sua pergunta.',
  aiKeyLabel: 'Chave API (OpenRouter / OpenAI)',
  aiKeyPlaceholder: 'sk-or-... ou sk-...',
  aiKeySaveBtn: 'Salvar chave',
  aiKeySavedToast: 'Chave API salva no IndexedDB!',
  aiKeySectionLabel: 'Assistente IA (OpenRouter / OpenAI)',
  aiKeySheetHint:
    'Salva localmente no IndexedDB deste aparelho. Aceita chave OpenRouter (sk-or-..., modelos gratuitos) ou OpenAI (sk-..., também habilita voz neural OpenAI).',
  aiKeyStatusSaved: 'Chave salva no IndexedDB',
  aiKeyStatusEmpty: 'Nenhuma chave salva ainda',
  aiKeyClearBtn: 'Remover',
  aiKeyRemovedToast: 'Chave API removida.',
  aiInvalidKeyToast: 'Chave API inválida ou expirada.',
  aiErrorToast: 'Não foi possível obter explicação agora. Verifique sua conexão ou chave.',
  aiCopyBtn: 'Copiar',
  aiCopiedToast: 'Explicação copiada!',
  aiListenBtn: 'Ouvir',
  aiEmptySelectionToast: 'Não há texto selecionável nesta página para explicar.',
  aiKeyConfigTitle: 'Configurar chave API',

  // PDF Page Crop Tool
  cropBtnTitle: 'Recortar página (Crop)',
  cropSheetBtn: 'Recortar página e salvar',
  cropModalTitle: 'Recortar página',
  cropHint: 'Arraste sobre a página para escolher a área do recorte',
  cropSelectAllBtn: 'Página inteira',
  cropCopyBtn: 'Copiar',
  cropSavePdfBtn: 'Salvar PDF',
  cropSavePngBtn: 'Salvar PNG',
  cropLoadingText: 'Preparando página em alta resolução...',
  cropSavedPngToast: 'Recorte salvo em PNG!',
  cropSavedPdfToast: 'Recorte salvo em PDF!',
  cropCopiedToast: 'Recorte copiado para a área de transferência!',
  cropCopyErrorToast: 'Não foi possível copiar neste navegador. Use Salvar PNG ou PDF.',

  // Desktop PDF Zoom
  zoomOutTitle: 'Diminuir zoom (Ctrl -)',
  zoomInTitle: 'Aumentar zoom (Ctrl +)',
  zoomResetTitle: 'Ajustar página à tela (Ctrl 0)',
  zoomFitToast: 'Zoom ajustado à tela',

  // Save As
  saveAsBtnTitle: 'Salvar como... (Ctrl+S)',
  saveAsSheetBtn: 'Salvar como...',
  saveAsPrompt: 'Nome do arquivo para salvar:',
  saveAsSavedToast: 'Arquivo salvo como "{name}"',
  saveAsErrorToast: 'Não foi possível salvar este arquivo agora.',

  // Highlights & Notes
  hlYellow: 'Amarelo',
  hlGreen: 'Verde',
  hlPink: 'Rosa',
  hlBlue: 'Azul',
  hlModeBtnTitle: 'Marca-texto',
  hlModeHint: 'Toque ou selecione uma frase',
  hlListCountBtn: 'Grifos ({count})',
  hlDoneBtn: 'Pronto',
  hlDeleteBtn: 'Apagar',
  hlModeOnToast: 'Marca-texto ativado — toque ou selecione qualquer frase.',
  hlNoteBtn: 'Nota',
  hlNotePrompt: 'Adicione uma nota para este trecho:',
  hlSavedToast: 'Grifo salvo!',
  hlNoteSavedToast: 'Nota salva!',
  hlDeletedToast: 'Grifo removido.',
  hlTabTitle: 'Grifos',
  hlSheetBtn: 'Grifos & Notas',
  cardShareBook: 'Compartilhar',
  cardInstallApp: 'Baixar App',
  cardSaveFolio: 'Salvar no Folio',
  cardSaveAs: 'Salvar como',
  cardAiExplain: 'Explicar IA',
  cardAiRecap: 'Relembrar',
  cardHighlights: 'Grifos',
  cardHighlighter: 'Marca-texto',
  cardSignPdf: 'Assinar PDF',
  cardCropPage: 'Recortar',
  hlEmpty: 'Selecione qualquer frase durante a leitura para grifar ou adicionar uma nota.',
  hlExportBtn: 'Exportar resumo (.md)',
  hlExportedToast: 'Resumo de grifos exportado!',

  // TTS Sleep Timer
  ttsSleepLabel: 'Timer de dormir',
  ttsSleepOff: 'Off',
  ttsSleepActiveToast: 'Áudio vai pausar em {min} min.',
  ttsSleepDoneToast: 'Timer de dormir finalizado — leitura pausada.',

  // AI Recap (NotebookLM-style)
  aiModeRecap: 'Relembrar',
  aiRecapSheetBtn: 'Relembrar onde parei (IA)',
  aiClearHistoryTitle: 'Limpar conversa deste livro',
  aiHistoryClearedToast: 'Histórico da conversa limpo.',
  driveProgressSyncedToast: 'Página atualizada pelo Drive (pág. {page}).',
  privacyPolicyLink: 'Política de Privacidade',
  proBadge: 'PRO',
  proPlanSectionLabel: 'Seu Plano',
  proPlanFreeStatus: 'Modo Grátis (Leitura + Marca-texto)',
  proPlanActiveStatus: 'Folio Pro Ativo',
  proPlanOwnerStatus: 'Folio Pro (Dono)',
  proPlanUpgradeBtn: 'Desbloquear Folio Pro',
  proPlanManageBtn: 'Detalhes do Plano',
  proModalTitle: 'Folio Pro',
  proModalPrice: 'R$ 19,90 · Pagamento único',
  proReasonTts: 'A narração em áudio neural faz parte do Folio Pro.',
  proReasonAi: 'O assistente de estudo com IA faz parte do Folio Pro.',
  proReasonShare: 'Compartilhar links de livros faz parte do Folio Pro.',
  proReasonGeneral: 'Use o modo leitura e o marca-texto grátis para sempre, ou desbloqueie todos os recursos com o Folio Pro.',
  proFreeGroupTitle: 'Grátis para sempre',
  proFreeItem1: 'Leitura ilimitada offline (PDF, EPUB, Word, Excel, NF-e)',
  proFreeItem2: '6 temas de papel de livro, fontes, zoom e modo livro',
  proFreeItem3: 'Marca-texto com 4 cores, notas e pastas',
  proPaidGroupTitle: 'Exclusivo no Folio Pro',
  proPaidItem1: 'Narração em áudio neural integrada (sujeita a limite conforme usuários simultâneos) + opção de usar sua própria API Key da OpenAI sem limites',
  proPaidItem2: 'Assistente de estudo com IA (com sua API Key da OpenAI), microfone e histórico por livro',
  proPaidItem3: 'Compartilhar livros com link direto pelo seu Google Drive',
  proNeuralLimitNote: 'Aviso transparente: a voz neural integrada (Edge TTS) é compartilhada e pode sofrer limite conforme o número de usuários. A voz offline do aparelho é sempre ilimitada, e você pode adicionar sua própria API Key da OpenAI para usar Voz Neural da OpenAI e IA direto na sua conta.',
  openAiGuideSummary: 'Como criar sua API Key da OpenAI (passo a passo)',
  openAiGuideStep1: 'Acesse o OpenAI Platform / Playground em platform.openai.com e faça login (ou crie sua conta).',
  openAiGuideStep2: 'No menu Settings → Billing, adicione um crédito inicial (ex.: US$ 5 — rende meses de leitura e chat).',
  openAiGuideStep3: 'Abra API Keys, clique em "+ Create new secret key", dê o nome "Folio" e copie a chave (começa com sk-...).',
  openAiGuideStep4: 'Volte aqui no Folio (Fonte & Papel → Assistente IA), cole a chave, toque em Salvar e ative "Usar voz neural da OpenAI".',
  openAiGuideLinkLabel: 'Abrir OpenAI API Keys ↗',
  proSubscribeBtn: 'Desbloquear Folio Pro — R$ 19,90 (único)',
  proRestoreBtn: 'Restaurar compra',
  proPlayStoreSoonToast: 'Compra única disponível pelo Google Play assim que o app for publicado na loja.',
  proUnlockedToast: 'Folio Pro ativado! Todos os recursos liberados.',
  proNoPurchaseToast: 'Nenhuma compra do Folio Pro encontrada nesta conta.',
  proFooterNote: 'Pagamento único via Google Play (sem mensalidade). Acesso vitalício.',
  proSimFreeBtn: 'Simular Modo Grátis (teste)',
  proSimBackBtn: 'Voltar para Folio Pro (Dono)',
  aiRecapLoading: 'Montando resumo das últimas páginas lidas...',

  // Library Folders
  folderAll: 'Todas as pastas',
  folderNewBtn: '+ Pasta',
  folderNewPrompt: 'Nome da nova pasta (ex.: Livros, Trabalho, Estudos):',
  folderAssignTitle: 'Mover para pasta',
  folderNoneOption: 'Sem pasta',
  folderMovedToast: 'Movido para "{folder}"',
  folderRemovedToast: 'Removido da pasta',
  folderDeleteConfirm: 'Excluir a pasta "{folder}"? Os arquivos não serão apagados.',

  // PDF Sign & Fill
  signBtnTitle: 'Assinar / Preencher PDF',
  signSheetBtn: 'Assinar / Preencher PDF',
  signModalTitle: 'Assinar & Preencher PDF',
  signDrawBtn: 'Desenhar assinatura',
  signPlaceSavedBtn: 'Colocar assinatura',
  signAddTextBtn: '+ Texto',
  signAddDateBtn: '+ Data',
  signPadTitle: 'Desenhe sua assinatura',
  signPadHint: 'Use o dedo ou o mouse. Sua assinatura fica salva localmente neste aparelho para reusar.',
  signPadClearBtn: 'Limpar',
  signPadSaveBtn: 'Salvar assinatura',
  signTextPrompt: 'Digite o texto para inserir na página:',
  signSaveAsBtn: 'Salvar PDF como...',
  signSaveFolioBtn: 'Salvar no Folio',
  signHint: 'Toque em Colocar assinatura, + Texto ou + Data e arraste sobre a página.',
  signSavedToast: 'PDF assinado salvo!',
  signErrorToast: 'Não foi possível gerar o PDF assinado.',
  signInkBlack: 'Preto',
  signInkBlue: 'Azul',

  // Drive Auto-Sync
  driveReconnectingLabel: 'Conectando...',
  driveAutoSyncToast: 'Drive sincronizado automaticamente!',

  // Errors & Loading
  loadingPdf: 'Abrindo documento...',
  loadError: 'Não foi possível abrir este arquivo. Verifique se não está corrompido.',
  sampleBookName: 'A Arte da Leitura em Papel.pdf'
} as const;

export type I18nKey = keyof typeof PT_BR;

const EN: Record<I18nKey, string> = {
  appTitle: 'Folio — Offline Document Reader',
  brandName: 'Folio',
  langLabel: 'Language',
  langPt: 'Português (BR)',
  langEn: 'English',

  openPdf: 'Add',
  openPdfAria: 'Add PDF, XML, Word or Excel',
  installApp: 'Install App',
  installAppTitle: 'Download and set up on phone or PC',
  paperButton: 'Paper',
  paperButtonAria: 'Paper and font settings',
  aaButton: 'Aa',
  aaButtonTitle: 'Font, text size and paper color',
  backLibrary: 'Library',
  backLibraryTitle: 'Return to your library',
  sidebarTitle: 'Contents, pages and bookmarks',
  searchTitle: 'Search document (Ctrl+F)',
  markStoppedTitle: 'Mark where I stopped (B)',
  markStoppedActiveTitle: 'Marked as where you stopped (click to update)',
  fullscreenTitle: 'Fullscreen (F)',
  focusToggleHint: 'Tap center to show or hide controls',

  libraryTitle: 'Your files with real book comfort on PC and mobile.',
  librarySubtitleEmpty:
    'PDFs, XML invoices, Word docs, and Excel sheets on warm book paper — archived offline on this device.',
  librarySearchPlaceholder: 'Search by name or invoice...',
  chooseDocBtn: 'Choose files',
  trySampleBtn: 'Open sample book',
  supportedFormatsNote: 'PDF · EPUB · XML / NF-e · Word (.docx) · Excel (.xlsx, .xls, .csv)',
  driveFooterHint:
    'Connect the app to your Google Drive to save space on your device.',
  cardContinueBtn: 'Continue',
  cardContinuePageBtn: 'Continue · p. {page}',
  cardReadBtn: 'Read',
  cardOpenBtn: 'Open',
  cardStoppedAt: 'Stopped at p. {page} of {total}',

  continueSectionLabel: 'Continue reading',
  readingNowLabel: 'Reading now',
  continueReadingCta: 'Continue reading',
  continueNotice: 'You stopped on page {page} of {total} ({pct}%)',
  continueMarkedNotice: 'Bookmarked at page {page} of {total} ({pct}%)',
  continueDocNotice: 'Recently opened · {subtitle}',
  continueBtn: 'Continue',

  driveBtn: 'Drive',
  driveConnected: 'Drive on',
  driveSyncing: 'Syncing...',
  driveModalTitle: 'Automatic Google Drive Backup',
  driveModalDesc:
    'Each person connects their own Google account. Your files stay inside a private "Folio" folder on your own Drive (15 GB free) and sync across PC, Android, and iPhone while staying cached offline.',
  driveConnectBtn: 'Connect Google Drive',
  driveSyncNowBtn: 'Sync now',
  driveDisconnectBtn: 'Disconnect',
  driveClientIdLabel: 'Google OAuth Client ID',
  driveClientIdPlaceholder: 'xxxxxxxx.apps.googleusercontent.com',
  driveClientIdHint:
    'Paste your Google Cloud Web OAuth Client ID with Google Drive API enabled and your app origin URL authorized.',
  driveSyncedToast: 'Synced with Drive ({down} downloaded, {up} uploaded).',
  driveUploadedToast: 'Saved to Google Drive.',
  driveNeedClientIdToast: 'Enter a Google OAuth Client ID to connect.',
  driveErrorToast: 'Could not connect to Google Drive.',
  driveSyncedBadge: 'Drive',

  tabAll: 'All',
  tabPdf: 'PDF',
  tabXml: 'XML / NF-e',
  tabWord: 'Word',
  tabExcel: 'Excel',
  tabEpub: 'EPUB',

  shelfTitle: 'Your Offline Library',
  shelfEmptyTitle: 'No saved documents yet',
  shelfEmptyDesc:
    'Add PDFs, XML invoices, Word docs, or Excel spreadsheets. Everything stays archived locally with covers and offline access.',
  shelfEmptyTab: 'No files in this category yet.',
  shelfEmptySearch: 'No documents match "{query}".',
  shelfCountOne: '1 document saved offline (IndexedDB)',
  shelfCountMany: '{count} documents saved offline (IndexedDB)',
  pageProgressPill: 'p. {page}/{total}',
  markedPill: 'Stopped here',
  removeBookTitle: 'Remove from library',
  removeBookConfirm: 'Remove "{name}" from locally saved files on this device?',
  removeBookConfirmDrive: 'Remove "{name}" from this device and also from Google Drive?',
  bookRemovedToast: '"{name}" removed from library.',
  bookRemovedDriveToast: '"{name}" removed from this device and Google Drive.',
  bookArchivedToast: '"{name}" saved to your offline library.',
  unsupportedFormatToast: 'Unsupported format. Use PDF, XML, DOCX, XLSX, XLS, or CSV.',

  resumeBannerText: 'You stopped on page {page}',
  resumeBannerMarkedText: 'You marked page {page} where you stopped',
  resumeGoFirst: 'Go to p. 1',
  resumeDismiss: 'OK',
  markedToast: 'Page {page} marked as where you stopped.',
  unmarkedToast: 'Bookmark on page {page} removed.',

  modeReflow: 'Text',
  modePdf: 'PDF',
  modeReflowFull: 'Reflow Text (adjustable)',
  modePdfFull: 'Original PDF',
  viewScroll: 'Scroll',
  viewSingle: 'Single',
  viewSpread: 'Book (2 pg)',
  spreadNote: 'Book spread (2 pages) is available on screens 900px or wider.',
  prevPage: 'Previous',
  nextPage: 'Next',
  prevPageAria: 'Previous page',
  nextPageAria: 'Next page',
  zoomFitWidth: 'Width',
  zoomFitPage: 'Page',
  zoomOutAria: 'Zoom out',
  zoomInAria: 'Zoom in',
  pageWatermark: 'Page {page} of {total} · {pct}%',
  pageLeafWatermark: 'Page {page} ({leaf}/{leaves}) of {total} · {pct}%',
  pageDivider: 'Page {page}',
  jumpPrompt: 'Jump to page? (1 to {total})',
  imagePageNotice: 'Artwork / scanned page rendered on book paper.',
  emptyPageText: 'This page contains no extractable text.',
  switchToPdfBtn: 'View Original PDF',

  nfeBadge: 'Electronic Invoice (NF-e)',
  nfceBadge: 'Consumer Invoice (NFC-e)',
  xmlBadge: 'XML Document',
  nfeSummaryTab: 'NF-e Summary',
  xmlTreeTab: 'Tree View',
  xmlRawTab: 'Formatted XML',
  xmlFilterPlaceholder: 'Filter XML tags or text...',
  nfeIssuer: 'Issuer',
  nfeRecipient: 'Recipient',
  nfeAccessKey: 'Access Key',
  nfeCopyKey: 'Copy key',
  nfeCopied: 'Key copied!',
  nfeItems: 'Items / Products ({count})',
  nfeTotals: 'Invoice Totals',
  nfeNumber: 'Number / Series',
  nfeIssueDate: 'Issued',
  nfeOperation: 'Operation',
  nfeTotalValue: 'Total Value',
  nfeProductsTotal: 'Products',
  nfeDiscount: 'Discount',
  nfeFreight: 'Freight',
  nfeTaxes: 'Taxes / ICMS',
  nfeQty: 'Qty',
  nfeUnitPrice: 'Unit',
  nfeItemTotal: 'Total',
  nfeProductDesc: 'Description',
  nfeNotInformed: 'Not provided',

  excelFilterPlaceholder: 'Filter rows in this sheet...',
  excelRowsCount: '{shown} of {total} rows',
  excelSheetCount: '{count} sheets',
  excelSingleSheet: '1 sheet',
  excelEmptySheet: 'This sheet is empty.',

  wordDocSubtitle: 'Word Document',
  wordEmptyDoc: 'Could not extract text from this Word document.',

  appearanceTitle: 'Font & Paper',
  appearanceSubtitle: 'Customize typography and page tone',
  sectionMode: 'Reading Mode',
  sectionFontSize: 'Text Size',
  fontSizePresetNormal: 'Normal',
  fontSizePresetLarge: 'Large',
  fontSizePresetExtra: 'Larger',
  sectionFontFamily: 'Font Family (Offline)',
  sectionPaperColor: 'Paper Color',
  sectionFineTune: 'Fine Comfort',
  warmthLabel: 'Paper warmth',
  brightnessLabel: 'Brightness',
  contrastLabel: 'Ink contrast',
  textureLabel: 'Subtle paper fiber texture',
  lineHeightLabel: 'Line spacing',
  resetAppearance: 'Reset to Book Cream default',

  fontLiterataSub: 'Modern book serif',
  fontGaramondSub: 'Classic print serif',
  fontInterSub: 'Clean sans-serif',
  fontAtkinsonSub: 'High legibility',

  themePolenName: 'Warm Kindle',
  themePolenSub: 'Glare-free warm book paper',
  themeMarfimName: 'Soft Cream',
  themeMarfimSub: 'Matte gentle daylight',
  themeSepiaName: 'Kindle Sepia',
  themeSepiaSub: 'Soft aged book leaf',
  themeEinkName: 'Kindle E-Ink',
  themeEinkSub: 'Matte electronic ink',
  themeNoturnoName: 'Kindle Night',
  themeNoturnoSub: 'Matte dark without blue glare',
  themeOriginalName: 'Soft Page',
  themeOriginalSub: 'Neutral low-glare tone',

  tabOutline: 'Contents',
  tabThumbs: 'Pages',
  tabBookmarks: 'Bookmarks',
  outlineEmpty: 'This document has no chapter outline.',
  bookmarksEmpty: 'No bookmarks yet. Tap the ribbon button to mark where you stopped.',
  bookmarkStoppedBadge: 'Stopped here',
  bookmarkPageLabel: 'Page {page}',
  removeBookmarkAria: 'Remove bookmark',

  searchPlaceholder: 'Search word or phrase...',
  searchPromptHint: 'Type at least 2 characters to search.',
  searchScanning: 'Scanning page {page} of {total}...',
  searchNone: 'No matches found.',
  searchCount: '{current}/{total}',

  dropOverlayTitle: 'Drop documents here',
  dropOverlayDesc: 'PDF, XML/NF-e, Word and Excel are archived offline on your device',
  installModalTitle: 'Install & Open Files on Phone or PC',
  installAndroidTitle: 'Android (Chrome / Edge)',
  installAndroidSteps:
    'If opened from WhatsApp, tap ⋮ → "Open in Chrome", then tap ⋮ → "Install app". Your book stays saved offline inside Folio.',
  installIosTitle: 'iPhone / iPad (Safari)',
  installIosSteps:
    'Open this link in Safari → tap Share → "Add to Home Screen".',
  installPcTitle: 'Desktop (Chrome / Edge)',
  installPcSteps:
    'Click the Install icon in the address bar. Then right-click .pdf, .xml, .docx or .xlsx files → Open with → Folio (and set as default).',
  installOfflineNote:
    'Everything stays stored locally in IndexedDB on each device and works 100% offline.',
  closeLabel: 'Close',

  sectionTranslate: 'Local Translation (EN → PT-BR)',
  translateLiveLabel: 'Translate while reading (fast on mobile)',
  translateLivePageToast: 'Translating p. {page}...',
  translateLiveOnToast: 'Live translation on (next page prefetches automatically).',
  translateLiveOffToast: 'Switched back to original text.',
  translateBlockedByBilingualToast:
    'Bilingual mode is active: text stays original and only audio is translated. Turn off Bilingual mode to translate the page.',
  translateBtn: 'Export full book PDF in PT-BR',
  translateHint:
    'Runs 100% locally in your browser (no API key) and saves a translated copy to your library.',
  translatePreparing: 'Preparing local translator...',
  translateDownloading: 'Downloading language pack ({pct}%)...',
  translateExtracting: 'Reading pages ({done}/{total})...',
  translateRunning: 'Translating ({done}/{total} blocks · {pct}%)...',
  translateBuildingPdf: 'Building PT-BR book...',
  translateCancelBtn: 'Cancel',
  translateDoneToast: 'Translation complete! "{name}" saved to library.',
  translateEmptyToast: 'No selectable text found in this document (scanned/image PDF).',
  translateCancelledToast: 'Translation cancelled.',
  translateErrorToast: 'Could not translate in this browser. Try again in Chrome.',

  // Direct Book Sharing
  shareBookTitle: 'Share book',
  shareBookBtn: 'Share link to this book',
  saveSharedBookBtn: 'Save to my Folio',
  sharedInstallBtn: 'Get App',
  sharedInstallSheetBtn: 'Download App on phone',
  sharedInstallTitle: 'Install Folio app on your phone',
  sharePreparingToast: 'Creating book link...',
  shareCopiedToast: 'Book link copied! Recipients will open only this book.',
  shareNeedDriveToast: 'Connect your Google Drive to generate a direct link to this book.',
  shareErrorToast: 'Could not create share link right now. Check your connection.',
  shareMessageText: 'Read "{name}" on Folio:',
  shareLoadingText: 'Opening shared book...',
  shareLoadErrorText: 'This shared book is no longer available or the link expired.',
  shareOpenFolioBtn: 'Open Folio',
  shareSavedToast: '"{name}" saved to your offline library!',
  quickSaveBtn: 'Save to Folio',
  quickSaveBtnTitle: 'Save this document to your offline library and Google Drive',
  quickOpenedToast: 'Quick read mode (not saved to library).',

  // Text-to-Speech Audio Reader
  ttsBtnTitle: 'Listen to book (read aloud)',
  ttsPlayingToast: 'Reading aloud...',
  ttsPausedToast: 'Audio paused.',
  ttsEndedToast: 'Finished reading aloud.',
  ttsUnsupportedToast: 'Read aloud is not supported in this browser.',
  ttsEmptyToast: 'No readable text on this page to read aloud.',
  ttsSectionLabel: 'Read Aloud (Audio)',
  ttsVoiceLabel: 'Voice',
  ttsVoiceDefault: 'Device default voice',
  ttsSpeedLabel: 'Speed',
  ttsPlayBtn: 'Play',
  ttsLoadingBtn: 'Loading...',
  ttsPauseBtn: 'Pause',
  ttsStopBtn: 'Stop',
  ttsGroupNeural: 'Built-in Neural (Free)',
  ttsGroupOpenAi: 'OpenAI Neural (API Key)',
  ttsGroupOffline: 'Offline (Device)',
  ttsOpenAiToggleLabel: 'Use OpenAI Neural voice (TTS)',
  ttsOpenAiToggleHint: 'Off: uses the built-in free neural voice (Edge TTS).',
  ttsOpenAiNeedKeyToast: 'Save your OpenAI API key above to enable OpenAI Neural voice.',
  ttsOpenAiNeedOpenAiKeyToast:
    'OpenAI Neural voice requires an OpenAI key (sk-...). Built-in free neural voice is already active!',
  ttsOpenAiEnabledToast: 'OpenAI Neural voice enabled.',
  ttsOpenAiDisabledToast: 'Switched back to built-in free neural voice.',
  ttsFallbackOfflineToast: 'Neural voice unavailable — continuing with offline voice.',
  ttsOpenAiKeyInvalidToast: 'Invalid OpenAI key for audio — using built-in neural voice.',
  ttsOpenAiFallbackToast: 'OpenAI TTS unavailable right now — using built-in neural voice.',
  ttsBilingualLabel: 'Bilingual mode (translated audio)',
  ttsBilingualOff: 'Off',
  ttsBilingualHint:
    'Keeps original text on screen while narrating translated audio (EN → PT or PT → EN).',
  ttsBilingualEnPtToast: 'Bilingual mode enabled: English text → PT-BR audio.',
  ttsBilingualPtEnToast: 'Bilingual mode enabled: Portuguese text → English audio.',
  ttsBilingualOffToast: 'Bilingual mode off (audio in book language).',
  ttsBilingualPreparingToast: 'Preparing local translator for bilingual audio...',

  // AI Passage Explainer
  aiExplainBtnTitle: 'Explain passage or page with AI',
  aiExplainSelectionBtn: 'Explain selection',
  aiExplainPageBtn: 'Explain this page with AI',
  aiPanelTitle: 'AI Reading Companion',
  aiPanelSubtitle: 'Clear explanation right inside your page',
  aiModeExplain: 'Explain',
  aiModeSimplify: 'Simplify',
  aiModeSummary: 'Summarize',
  aiQuestionPlaceholder: 'Chat or ask about this passage...',
  aiAskBtn: 'Ask',
  aiMicBtnTitle: 'Ask by voice (microphone)',
  aiMicListeningText: 'Listening... pause freely to think, then tap Ask when ready',
  aiMicUnsupportedToast: 'Voice dictation is not supported in this browser. Try Chrome or Edge.',
  aiMicDeniedToast: 'Allow microphone access in your browser to talk by voice.',
  aiMicNoSpeechToast: 'No speech detected. Tap the microphone and try again.',
  aiMicNoMicToast: 'No microphone detected on this device.',
  aiMicErrorToast: 'Could not use the microphone right now. Please try again.',
  aiVoicePlaceholder: 'Ask or tap the mic to talk about this book...',
  aiLoadingText: 'Reading passage and preparing explanation...',
  aiNeedKeyHint:
    'Folio owner: tap Sign in with Google below to unlock your Vercel key. Other users: paste your OpenRouter (sk-or-...) or OpenAI (sk-...) key.',
  aiGoogleConnectBtn: 'Sign in with Google (Folio owner)',
  aiOwnerUnlockedToast: 'Google account authorized! Vercel AI unlocked for 180 days.',
  aiOwnerNotAllowedToast: 'This Google account is not authorized on the server. Sign in with the configured email.',
  aiNeedAuthToSendToast: 'Tap "Sign in with Google" above (or save an API key) to send your question.',
  aiKeyLabel: 'API Key (OpenRouter / OpenAI)',
  aiKeyPlaceholder: 'sk-or-... or sk-...',
  aiKeySaveBtn: 'Save key',
  aiKeySavedToast: 'API key saved in IndexedDB!',
  aiKeySectionLabel: 'AI Assistant (OpenRouter / OpenAI)',
  aiKeySheetHint:
    "Stored locally in this device's IndexedDB. Accepts OpenRouter (sk-or-..., free models) or OpenAI (sk-..., also unlocks optional OpenAI Neural TTS).",
  aiKeyStatusSaved: 'Key saved in IndexedDB',
  aiKeyStatusEmpty: 'No key saved yet',
  aiKeyClearBtn: 'Remove',
  aiKeyRemovedToast: 'API key removed.',
  aiInvalidKeyToast: 'Invalid or expired API key.',
  aiErrorToast: 'Could not get explanation right now. Check connection or key.',
  aiCopyBtn: 'Copy',
  aiCopiedToast: 'Explanation copied!',
  aiListenBtn: 'Listen',
  aiEmptySelectionToast: 'No readable text found on this page to explain.',
  aiKeyConfigTitle: 'Configure API key',

  // PDF Page Crop Tool
  cropBtnTitle: 'Crop page',
  cropSheetBtn: 'Crop page & save',
  cropModalTitle: 'Crop page',
  cropHint: 'Drag on the page to select the crop area',
  cropSelectAllBtn: 'Full page',
  cropCopyBtn: 'Copy',
  cropSavePdfBtn: 'Save PDF',
  cropSavePngBtn: 'Save PNG',
  cropLoadingText: 'Preparing high-resolution page...',
  cropSavedPngToast: 'Crop saved as PNG!',
  cropSavedPdfToast: 'Crop saved as PDF!',
  cropCopiedToast: 'Crop copied to clipboard!',
  cropCopyErrorToast: 'Clipboard copy unavailable here. Use Save PNG or PDF.',

  // Desktop PDF Zoom
  zoomOutTitle: 'Zoom out (Ctrl -)',
  zoomInTitle: 'Zoom in (Ctrl +)',
  zoomResetTitle: 'Fit page to screen (Ctrl 0)',
  zoomFitToast: 'Zoom reset to fit page',

  // Save As
  saveAsBtnTitle: 'Save as... (Ctrl+S)',
  saveAsSheetBtn: 'Save as...',
  saveAsPrompt: 'File name to save as:',
  saveAsSavedToast: 'File saved as "{name}"',
  saveAsErrorToast: 'Could not save this file right now.',

  // Highlights & Notes
  hlYellow: 'Yellow',
  hlGreen: 'Green',
  hlPink: 'Pink',
  hlBlue: 'Blue',
  hlModeBtnTitle: 'Highlighter',
  hlModeHint: 'Tap or select a sentence',
  hlListCountBtn: 'Highlights ({count})',
  hlDoneBtn: 'Done',
  hlDeleteBtn: 'Delete',
  hlModeOnToast: 'Highlighter on — tap or select any sentence.',
  hlNoteBtn: 'Note',
  hlNotePrompt: 'Add a note for this highlight:',
  hlSavedToast: 'Highlight saved!',
  hlNoteSavedToast: 'Note saved!',
  hlDeletedToast: 'Highlight removed.',
  hlTabTitle: 'Highlights',
  hlSheetBtn: 'Highlights & Notes',
  cardShareBook: 'Share',
  cardInstallApp: 'Get App',
  cardSaveFolio: 'Save to Folio',
  cardSaveAs: 'Save as',
  cardAiExplain: 'AI Explain',
  cardAiRecap: 'Recap',
  cardHighlights: 'Highlights',
  cardHighlighter: 'Highlighter',
  cardSignPdf: 'Sign PDF',
  cardCropPage: 'Crop Page',
  hlEmpty: 'Select any sentence while reading to highlight it or add a note.',
  hlExportBtn: 'Export notes (.md)',
  hlExportedToast: 'Highlights exported!',

  // TTS Sleep Timer
  ttsSleepLabel: 'Sleep timer',
  ttsSleepOff: 'Off',
  ttsSleepActiveToast: 'Audio will pause in {min} min.',
  ttsSleepDoneToast: 'Sleep timer finished — audio paused.',

  // AI Recap (NotebookLM-style)
  aiModeRecap: 'Recap',
  aiRecapSheetBtn: 'Recap where I left off (AI)',
  aiClearHistoryTitle: 'Clear chat history for this book',
  aiHistoryClearedToast: 'Chat history cleared.',
  driveProgressSyncedToast: 'Synced reading position from Drive (p. {page}).',
  privacyPolicyLink: 'Privacy Policy',
  proBadge: 'PRO',
  proPlanSectionLabel: 'Your Plan',
  proPlanFreeStatus: 'Free Mode (Reading + Highlighter)',
  proPlanActiveStatus: 'Folio Pro Active',
  proPlanOwnerStatus: 'Folio Pro (Owner)',
  proPlanUpgradeBtn: 'Unlock Folio Pro',
  proPlanManageBtn: 'Plan Details',
  proModalTitle: 'Folio Pro',
  proModalPrice: 'R$ 19.90 · One-time',
  proReasonTts: 'Neural audio narration is part of Folio Pro.',
  proReasonAi: 'The AI study assistant is part of Folio Pro.',
  proReasonShare: 'Sharing book links is part of Folio Pro.',
  proReasonGeneral: 'Enjoy unlimited reading and highlighting free forever, or unlock everything with Folio Pro.',
  proFreeGroupTitle: 'Free forever',
  proFreeItem1: 'Unlimited offline reading (PDF, EPUB, Word, Excel, XML)',
  proFreeItem2: '6 book-paper themes, fonts, zoom, and book mode',
  proFreeItem3: '4-color highlighter, notes, and folders',
  proPaidGroupTitle: 'Included in Folio Pro',
  proPaidItem1: 'Built-in neural voice narration (subject to limits based on concurrent users) + option to use your own OpenAI API Key with no app limits',
  proPaidItem2: 'AI study assistant (with your own OpenAI API Key), voice mic & per-book chat history',
  proPaidItem3: 'Share books via direct links from your Google Drive',
  proNeuralLimitNote: 'Transparent note: built-in neural voice (Edge TTS) is shared and may be rate-limited depending on concurrent users. Your device offline voice is always unlimited, and you can connect your own OpenAI API Key to use OpenAI Neural TTS & AI directly on your account.',
  openAiGuideSummary: 'How to create your OpenAI API Key (step-by-step)',
  openAiGuideStep1: 'Open the OpenAI Platform / Playground at platform.openai.com and sign in (or create an account).',
  openAiGuideStep2: 'Go to Settings → Billing and add a small balance (e.g., $5 — lasts months of reading and study chat).',
  openAiGuideStep3: 'Open API Keys, click "+ Create new secret key", name it "Folio", and copy the key (starts with sk-...).',
  openAiGuideStep4: 'Return to Folio (Font & Paper → AI Assistant), paste the key, tap Save, and enable "Use OpenAI Neural Voice".',
  openAiGuideLinkLabel: 'Open OpenAI API Keys ↗',
  proSubscribeBtn: 'Unlock Folio Pro — R$ 19.90 (one-time)',
  proRestoreBtn: 'Restore purchase',
  proPlayStoreSoonToast: 'One-time purchase will be processed via Google Play once live on the Play Store.',
  proUnlockedToast: 'Folio Pro activated! All features unlocked.',
  proNoPurchaseToast: 'No Folio Pro purchase found for this account.',
  proFooterNote: 'One-time purchase via Google Play (no subscription). Lifetime access.',
  proSimFreeBtn: 'Preview Free Mode (test)',
  proSimBackBtn: 'Return to Folio Pro (Owner)',
  aiRecapLoading: 'Summarizing the last pages you read...',

  // Library Folders
  folderAll: 'All folders',
  folderNewBtn: '+ Folder',
  folderNewPrompt: 'New folder name (e.g., Books, Work, Study):',
  folderAssignTitle: 'Move to folder',
  folderNoneOption: 'No folder',
  folderMovedToast: 'Moved to "{folder}"',
  folderRemovedToast: 'Removed from folder',
  folderDeleteConfirm: 'Delete folder "{folder}"? Your files will not be deleted.',

  // PDF Sign & Fill
  signBtnTitle: 'Sign / Fill PDF',
  signSheetBtn: 'Sign / Fill PDF',
  signModalTitle: 'Sign & Fill PDF',
  signDrawBtn: 'Draw signature',
  signPlaceSavedBtn: 'Place signature',
  signAddTextBtn: '+ Text',
  signAddDateBtn: '+ Date',
  signPadTitle: 'Draw your signature',
  signPadHint: 'Use your finger or mouse. Your signature stays saved locally on this device for reuse.',
  signPadClearBtn: 'Clear',
  signPadSaveBtn: 'Save signature',
  signTextPrompt: 'Enter the text to place on the page:',
  signSaveAsBtn: 'Save PDF as...',
  signSaveFolioBtn: 'Save to Folio',
  signHint: 'Tap Place signature, + Text or + Date, then drag it onto the page.',
  signSavedToast: 'Signed PDF saved!',
  signErrorToast: 'Could not generate the signed PDF.',
  signInkBlack: 'Black',
  signInkBlue: 'Blue',

  // Drive Auto-Sync
  driveReconnectingLabel: 'Connecting...',
  driveAutoSyncToast: 'Drive synced automatically!',

  loadingPdf: 'Opening document...',
  loadError: 'Could not open this file. Please check that it is valid.',
  sampleBookName: 'The Art of Paper Reading.pdf'
};

const DICTIONARIES: Record<Locale, Record<I18nKey, string>> = {
  'pt-BR': PT_BR,
  en: EN
};

let currentLocale: Locale = detectInitialLocale();
const listeners = new Set<(locale: Locale) => void>();

function detectInitialLocale(): Locale {
  try {
    const saved = localStorage.getItem(LOCALE_STORAGE_KEY);
    if (saved === 'pt-BR' || saved === 'en') {
      return saved;
    }
  } catch {
    // ignore
  }
  if (typeof navigator !== 'undefined' && navigator.language?.toLowerCase().startsWith('en')) {
    return 'en';
  }
  return 'pt-BR';
}

export function getLocale(): Locale {
  return currentLocale;
}

export function setLocale(locale: Locale): void {
  currentLocale = locale;
  try {
    localStorage.setItem(LOCALE_STORAGE_KEY, locale);
  } catch {
    // ignore
  }
  if (typeof document !== 'undefined') {
    document.documentElement.lang = locale;
    document.title = t('appTitle');
    applyStaticTranslations();
  }
  listeners.forEach((cb) => cb(locale));
}

export function onLocaleChange(cb: (locale: Locale) => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function t(key: I18nKey, params?: Record<string, string | number>): string {
  let text = DICTIONARIES[currentLocale][key] ?? PT_BR[key] ?? key;
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      text = text.replaceAll(`{${k}}`, String(v));
    }
  }
  return text;
}

export function applyStaticTranslations(root: ParentNode = document): void {
  root.querySelectorAll<HTMLElement>('[data-i18n]').forEach((el) => {
    const key = el.dataset.i18n as I18nKey | undefined;
    if (key) el.textContent = t(key);
  });
  root.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('[data-i18n-placeholder]').forEach((el) => {
    const key = el.dataset.i18nPlaceholder as I18nKey | undefined;
    if (key) el.placeholder = t(key);
  });
  root.querySelectorAll<HTMLElement>('[data-i18n-title]').forEach((el) => {
    const key = el.dataset.i18nTitle as I18nKey | undefined;
    if (key) el.title = t(key);
  });
  root.querySelectorAll<HTMLElement>('[data-i18n-aria]').forEach((el) => {
    const key = el.dataset.i18nAria as I18nKey | undefined;
    if (key) el.setAttribute('aria-label', t(key));
  });
}
