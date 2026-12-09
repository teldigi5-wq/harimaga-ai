/* ==========================================================
   HARI MAGA AI
   MULTILINGUAL TRANSLATIONS (English / Sinhala / Tamil)
   ========================================================== */

export const TRANSLATIONS = {
    en: {
        appName: "Hari Maga AI",
        appSubtitle: "PUBLIC SERVICE GUIDE",
        independentBadge: "Independent Information Guide • Not an official government portal",
        statusReady: "Frontend Demo Ready",
        statusThinking: "Preparing guidance...",
        statusResponding: "Generating guidance...",
        statusOffline: "Offline (local mode)",
        skipToInput: "Skip to message input",

        sidebar: {
            newChat: "New chat",
            searchChats: "Search chats",
            searchPlaceholder: "Search conversations...",
            pinned: "Pinned",
            recent: "Recent",
            emptyTitle: "No conversations yet",
            emptyDesc: "Your demo conversations are saved locally in this browser.",
            noSearchMatches: "No matching conversations.",
            helpAbout: "About & Privacy",
            settings: "Settings",
            guestUser: "Citizen Guest",
            demoAccount: "Local Demo Mode",
            collapse: "Collapse sidebar",
            expand: "Expand sidebar",
            close: "Close sidebar",
            pin: "Pin conversation",
            unpin: "Unpin conversation",
            rename: "Rename conversation",
            delete: "Delete conversation",
            renamedToast: "Conversation renamed.",
            deletedToast: "Conversation deleted."
        },

        header: {
            openSidebar: "Open navigation",
            toggleSmartAccess: "Toggle Smart Access",
            language: "Language",
            moreOptions: "More options",
            exportChat: "Export conversation",
            clearChat: "Clear all local chats",
            savedResponses: "View saved services",
            aboutPlatform: "About Hari Maga AI"
        },

        welcome: {
            eyebrow: "INDEPENDENT SRI LANKAN PUBLIC SERVICE GUIDE",
            headlineTop: "How can I help you",
            headlineAccent: "today?",
            description:
                "Your intelligent guide to Sri Lankan public services. Explore document requirements, step-by-step journeys, and service locations.",
            categoriesTitle: "POPULAR SERVICE GUIDES",
            categoriesSubtitle: "Select a topic to start an interactive demonstration",
            trustNote:
                "Demonstration mode: Verify official fees, deadlines, and procedures with relevant Sri Lankan authorities.",
            prompts: [
                {
                    id: "nic",
                    icon: "fa-solid fa-id-card",
                    tone: "blue",
                    title: "National Identity Card",
                    subtitle: "First-time & renewal requirements",
                    prompt: "How can I apply for a National Identity Card?"
                },
                {
                    id: "passport",
                    icon: "fa-solid fa-passport",
                    tone: "purple",
                    title: "Passport Services",
                    subtitle: "Documents & application journey",
                    prompt: "What documents are required for a passport?"
                },
                {
                    id: "birth",
                    icon: "fa-solid fa-file-lines",
                    tone: "cyan",
                    title: "Birth Certificate",
                    subtitle: "Certified copies & registration",
                    prompt: "How can I obtain a birth certificate?"
                },
                {
                    id: "tin",
                    icon: "fa-solid fa-receipt",
                    tone: "emerald",
                    title: "TIN Registration",
                    subtitle: "Taxpayer Identification Number guide",
                    prompt: "How can I register for a TIN?"
                },
                {
                    id: "driving",
                    icon: "fa-solid fa-car",
                    tone: "amber",
                    title: "Driving Licence",
                    subtitle: "New application & medical check",
                    prompt: "How do I apply for a driving licence?"
                },
                {
                    id: "police",
                    icon: "fa-solid fa-shield-halved",
                    tone: "rose",
                    title: "Police Clearance",
                    subtitle: "Certificate eligibility & steps",
                    prompt: "How can I obtain police clearance?"
                }
            ]
        },

        composer: {
            placeholder: "Ask about a Sri Lankan public service...",
            attachFile: "Attach document or image",
            openCamera: "Capture document with camera",
            voiceInput: "Voice dictation",
            voiceMode: "Open full-screen voice mode",
            send: "Send message",
            stop: "Stop generating",
            disclaimer:
                "Hari Maga AI (Demo) provides sample guidance stored locally. Uploaded files are not sent to any server or verified.",
            demoNotice:
                "Frontend Demo: Files are previewed locally only — no server upload or OCR verification is performed.",
            dropHint: "Drop PDF, DOCX, TXT, or image files here (max 5 MB)"
        },

        messages: {
            you: "You",
            assistant: "Hari Maga AI",
            demoTag: "Demo Guidance",
            copy: "Copy",
            copied: "Copied",
            regenerate: "Regenerate",
            readAloud: "Read aloud",
            stopReading: "Stop reading",
            helpful: "Helpful",
            notHelpful: "Not helpful",
            retry: "Try again",
            stopped: "Response generation stopped.",
            scrollToBottom: "Scroll to latest messages",
            attachmentsLabel: "Attached locally"
        },

        responses: {
            demoDisclaimer:
                "Demonstration Guidance — Sample information for frontend preview only. Always confirm current rules with the relevant office.",
            verifiedLabel: "Sample Reference",
            unverifiedLabel: "Estimated / Illustrative",
            requiredBadge: "Required",
            optionalBadge: "Optional",
            saveService: "Save service",
            savedService: "Saved",
            viewDetails: "View details",
            stepLabel: "Step",
            saveJourney: "Save journey",
            journeySaved: "Journey saved",
            nextStep: "Next step",
            prevStep: "Previous",
            markComplete: "Mark completed",
            completed: "Completed",
            progressLabel: "Progress",
            nextActionsTitle: "Suggested Next Actions",
            documentsTitle: "Document Checklist",
            servicesTitle: "Related Service Guides",
            noticesTitle: "Important Information",
            officeTitle: "Relevant Office Information (Sample)",
            sourcesTitle: "Reference Sources"
        },

        smartAccess: {
            eyebrow: "CONTEXTUAL ASSISTANT",
            title: "Smart Access",
            close: "Close Smart Access",
            emptyTitle: "Your service hub",
            emptyDesc:
                "Start a conversation or select a guide to see interactive journeys, document checklists, and saved services here.",
            journeyTitle: "Active Application Journey",
            documentsTitle: "Required Documents",
            savedTitle: "Saved Services",
            quickServicesTitle: "Quick Service Shortcuts",
            noSaved: "No saved services yet. Save any service card to keep it handy."
        },

        voice: {
            title: "Hari Maga Voice Mode",
            subtitle: "Frontend Speech Demonstration",
            listening: "Listening... Speak clearly",
            speaking: "Speaking guidance...",
            processing: "Preparing response...",
            idle: "Tap the microphone to speak",
            muted: "Microphone muted",
            unsupported:
                "Speech recognition is not supported in this browser. Please try Chrome or Edge, or type your question.",
            permissionDenied:
                "Microphone access was denied. Enable microphone permission in your browser settings.",
            mute: "Mute",
            unmute: "Unmute",
            startListening: "Start listening",
            stopSession: "Stop",
            close: "Exit voice mode",
            transcriptPlaceholder: "Your live speech transcript will appear here..."
        },

        camera: {
            title: "Capture Document Photo",
            subtitle: "Captured images stay in your browser session only.",
            starting: "Requesting camera permission...",
            capture: "Capture photo",
            retake: "Retake",
            usePhoto: "Attach photo",
            cancel: "Cancel",
            permissionDenied:
                "Camera permission was denied or blocked. You can still upload an image file instead.",
            unavailable: "No camera device was detected on this system."
        },

        attachment: {
            invalidFile: "Invalid file selected.",
            emptyFile: "The selected file is empty.",
            tooLarge: "File exceeds the 5 MB size limit.",
            unsupportedType:
                "Unsupported file type. Allowed: PDF, DOC, DOCX, TXT, JPG, PNG, WEBP.",
            signatureMismatch:
                "File contents do not match its declared format and was rejected for safety.",
            readFailed: "Could not inspect the selected file.",
            maxReached: "Maximum 4 attachments allowed per message.",
            added: "File attached locally for preview."
        },

        modals: {
            close: "Close",
            cancel: "Cancel",
            confirm: "Confirm",
            deleteTitle: "Delete conversation?",
            deleteMessage:
                "This removes the conversation from your browser's local storage.",
            renameTitle: "Rename conversation",
            renameLabel: "Conversation title",
            settingsTitle: "Settings & Accessibility",
            languageLabel: "Interface & Assistant Language",
            highContrastLabel: "High contrast borders & text",
            fontScaleLabel: "Larger readable text",
            reducedMotionLabel: "Reduce interface animations",
            customInstructionsLabel: "Custom guidance focus (local only)",
            customInstructionsPlaceholder:
                "e.g., Prefer brief bullet points and Colombo office examples...",
            clearDataLabel: "Clear all local demo data",
            clearDataButton: "Clear local data",
            clearDataConfirm: "All local conversations and preferences were cleared.",
            aboutTitle: "About Hari Maga AI & Privacy",
            aboutBody:
                "Hari Maga AI is an independent Sri Lankan public-service guidance frontend demonstration. It is not an official government portal and does not submit applications, verify documents, or transmit uploaded files to external servers. Non-sensitive preferences and demo chat history are saved only in your browser's localStorage."
        }
    },

    si: {
        appName: "හරි මග AI",
        appSubtitle: "රාජ්‍ය සේවා මාර්ගෝපදේශකය",
        independentBadge: "ස්වාධීන තොරතුරු මාර්ගෝපදේශයකි • නිල රාජ්‍ය වෙබ් අඩවියක් නොවේ",
        statusReady: "පෙරදසුන් මාදිලිය සූදානම්",
        statusThinking: "තොරතුරු සකසමින්...",
        statusResponding: "පිළිතුර සකසමින්...",
        statusOffline: "නොබැඳි (දේශීය මාදිලිය)",
        skipToInput: "පණිවිඩ කොටුව වෙත යන්න",

        sidebar: {
            newChat: "නව සංවාදයක්",
            searchChats: "සංවාද සොයන්න",
            searchPlaceholder: "සංවාද සොයන්න...",
            pinned: "පින් කළ සංවාද",
            recent: "මෑත සංවාද",
            emptyTitle: "තවම සංවාද නොමැත",
            emptyDesc: "ඔබේ ආදර්ශන සංවාද මෙම බ්‍රවුසරයේ පමණක් දේශීයව සුරැකේ.",
            noSearchMatches: "ගැලපෙන සංවාද හමු නොවීය.",
            helpAbout: "විස්තර සහ පෞද්ගලිකත්වය",
            settings: "සැකසුම්",
            guestUser: "ආගන්තුක පරිශීලක",
            demoAccount: "දේශීය ආදර්ශන මාදිලිය",
            collapse: "පැති තීරුව හකුළන්න",
            expand: "පැති තීරුව දිගහරින්න",
            close: "පැති තීරුව වසන්න",
            pin: "පින් කරන්න",
            unpin: "පින් ඉවත් කරන්න",
            rename: "නම වෙනස් කරන්න",
            delete: "මකන්න",
            renamedToast: "සංවාදයේ නම වෙනස් කරන ලදී.",
            deletedToast: "සංවාදය මකා දමන ලදී."
        },

        header: {
            openSidebar: "මෙනුව විවෘත කරන්න",
            toggleSmartAccess: "Smart Access පෙන්වන්න/සඟවන්න",
            language: "භාෂාව",
            moreOptions: "තවත් විකල්ප",
            exportChat: "සංවාදය බාගත කරන්න",
            clearChat: "සියලු දේශීය සංවාද මකන්න",
            savedResponses: "සුරැකි සේවා බලන්න",
            aboutPlatform: "හරි මග AI ගැන"
        },

        welcome: {
            eyebrow: "ස්වාධීන ශ්‍රී ලංකා රාජ්‍ය සේවා මාර්ගෝපදේශය",
            headlineTop: "අද ඔබට උදව් කළ හැක්කේ",
            headlineAccent: "කෙසේද?",
            description:
                "ශ්‍රී ලංකාවේ රාජ්‍ය සේවා සඳහා ඔබේ බුද්ධිමත් මාර්ගෝපදේශකය. අවශ්‍ය ලියකියවිලි, පියවරෙන් පියවර ක්‍රියාවලිය සහ සේවා ස්ථාන ගවේෂණය කරන්න.",
            categoriesTitle: "ජනප්‍රිය සේවා මාර්ගෝපදේශ",
            categoriesSubtitle: "ආදර්ශන මගපෙන්වීමක් ආරම්භ කිරීමට තෝරන්න",
            trustNote:
                "ආදර්ශන මාදිලියකි: නිල ගාස්තු, කාලසීමා සහ ක්‍රියාපටිපාටි අදාළ රාජ්‍ය ආයතන මගින් තහවුරු කර ගන්න.",
            prompts: [
                {
                    id: "nic",
                    icon: "fa-solid fa-id-card",
                    tone: "blue",
                    title: "ජාතික හැඳුනුම්පත",
                    subtitle: "නව අයදුම්පත් සහ අලුත් කිරීම",
                    prompt: "ජාතික හැඳුනුම්පතක් සඳහා අයදුම් කරන්නේ කෙසේද?"
                },
                {
                    id: "passport",
                    icon: "fa-solid fa-passport",
                    tone: "purple",
                    title: "විදේශ ගමන් බලපත්‍රය",
                    subtitle: "අවශ්‍ය ලියකියවිලි සහ පියවර",
                    prompt: "විදේශ ගමන් බලපත්‍රයක් සඳහා අවශ්‍ය ලියකියවිලි මොනවාද?"
                },
                {
                    id: "birth",
                    icon: "fa-solid fa-file-lines",
                    tone: "cyan",
                    title: "උප්පැන්න සහතිකය",
                    subtitle: "පිටපත් ලබාගැනීම සහ ලියාපදිංචිය",
                    prompt: "උප්පැන්න සහතිකයක් ලබා ගන්නේ කෙසේද?"
                },
                {
                    id: "tin",
                    icon: "fa-solid fa-receipt",
                    tone: "emerald",
                    title: "බදු හඳුනාගැනීමේ අංකය (TIN)",
                    subtitle: "ලියාපදිංචි වීමේ මගපෙන්වීම",
                    prompt: "TIN අංකයක් සඳහා ලියාපදිංචි වන්නේ කෙසේද?"
                },
                {
                    id: "driving",
                    icon: "fa-solid fa-car",
                    tone: "amber",
                    title: "රියදුරු බලපත්‍රය",
                    subtitle: "නව අයදුම්පත් සහ වෛද්‍ය පරීක්ෂණ",
                    prompt: "රියදුරු බලපත්‍රයක් සඳහා අයදුම් කරන්නේ කෙසේද?"
                },
                {
                    id: "police",
                    icon: "fa-solid fa-shield-halved",
                    tone: "rose",
                    title: "පොලිස් නිෂ්කාශන වාර්තාව",
                    subtitle: "සුදුසුකම් සහ අයදුම් පියවර",
                    prompt: "පොලිස් නිෂ්කාශන වාර්තාවක් ලබා ගන්නේ කෙසේද?"
                }
            ]
        },

        composer: {
            placeholder: "ශ්‍රී ලංකා රාජ්‍ය සේවාවක් ගැන අසන්න...",
            attachFile: "ලේඛනයක් හෝ රූපයක් අමුණන්න",
            openCamera: "කැමරාවෙන් ඡායාරූපයක් ගන්න",
            voiceInput: "හඬ මගින් ඇතුළත් කරන්න",
            voiceMode: "පූර්ණ තිර හඬ මාදිලිය",
            send: "යවන්න",
            stop: "නවත්වන්න",
            disclaimer:
                "හරි මග AI (ආදර්ශනය) දේශීයව සුරැකෙන නියැදි මගපෙන්වීම් සපයයි. අමුණන ගොනු කිසිදු සේවාදායකයකට නොයවයි.",
            demoNotice:
                "ආදර්ශන මාදිලිය: ගොනු දේශීයව පමණක් පෙන්වයි — සේවාදායක උඩුගත කිරීමක් හෝ OCR පරීක්ෂාවක් සිදු නොවේ.",
            dropHint: "PDF, DOCX, TXT හෝ රූප ගොනු මෙහි දමන්න (උපරිම 5 MB)"
        },

        messages: {
            you: "ඔබ",
            assistant: "හරි මග AI",
            demoTag: "ආදර්ශන මගපෙන්වීම",
            copy: "පිටපත්",
            copied: "පිටපත් විය",
            regenerate: "නැවත සකසන්න",
            readAloud: "හඬින් අසන්න",
            stopReading: "කියවීම නවත්වන්න",
            helpful: "ප්‍රයෝජනවත්",
            notHelpful: "ප්‍රයෝජනවත් නැත",
            retry: "නැවත උත්සාහ කරන්න",
            stopped: "පිළිතුර සැකසීම නවත්වන ලදී.",
            scrollToBottom: "නවතම පණිවිඩ වෙත යන්න",
            attachmentsLabel: "දේශීයව අමුණන ලදී"
        },

        responses: {
            demoDisclaimer:
                "ආදර්ශන මාර්ගෝපදේශය — පෙරදසුන සඳහා පමණි. සැමවිටම අදාළ කාර්යාලයෙන් නිල නීති තහවුරු කර ගන්න.",
            verifiedLabel: "නියැදි යොමුව",
            unverifiedLabel: "ඇස්තමේන්තු / ආදර්ශන",
            requiredBadge: "අත්‍යවශ්‍යයි",
            optionalBadge: "විකල්පයි",
            saveService: "සුරකින්න",
            savedService: "සුරැකුණි",
            viewDetails: "විස්තර බලන්න",
            stepLabel: "පියවර",
            saveJourney: "ගමන් මග සුරකින්න",
            journeySaved: "ගමන් මග සුරැකුණි",
            nextStep: "ඊළඟ පියවර",
            prevStep: "පෙර පියවර",
            markComplete: "සම්පූර්ණ ලෙස ලකුණු කරන්න",
            completed: "සම්පූර්ණයි",
            progressLabel: "ප්‍රගතිය",
            nextActionsTitle: "යෝජිත ඊළඟ පියවර",
            documentsTitle: "ලියකියවිලි පිරික්සුම් ලැයිස්තුව",
            servicesTitle: "අදාළ සේවා මාර්ගෝපදේශ",
            noticesTitle: "වැදගත් තොරතුරු",
            officeTitle: "අදාළ කාර්යාල තොරතුරු (නියැදි)",
            sourcesTitle: "යොමු මූලාශ්‍ර"
        },

        smartAccess: {
            eyebrow: "සන්දර්භීය සහායක",
            title: "Smart Access",
            close: "Smart Access වසන්න",
            emptyTitle: "ඔබේ සේවා මධ්‍යස්ථානය",
            emptyDesc:
                "අන්තර්ක්‍රියාකාරී පියවර, ලියකියවිලි ලැයිස්තු සහ සුරැකි සේවා මෙහි බැලීමට සංවාදයක් අරඹන්න.",
            journeyTitle: "ක්‍රියාකාරී අයදුම්පත් ගමන් මග",
            documentsTitle: "අවශ්‍ය ලියකියවිලි",
            savedTitle: "සුරැකි සේවා",
            quickServicesTitle: "ඉක්මන් සේවා කෙටිමං",
            noSaved: "තවම සුරැකි සේවා නොමැත."
        },

        voice: {
            title: "හරි මග හඬ මාදිලිය",
            subtitle: "බ්‍රවුසර හඬ ආදර්ශනය",
            listening: "සවන් දෙමින්... පැහැදිලිව කතා කරන්න",
            speaking: "මගපෙන්වීම කියවමින්...",
            processing: "පිළිතුර සකසමින්...",
            idle: "කතා කිරීමට මයික්‍රොෆෝනය ඔබන්න",
            muted: "මයික්‍රොෆෝනය නිහඬ කර ඇත",
            unsupported:
                "මෙම බ්‍රවුසරය හඬ හඳුනාගැනීමට සහාය නොදක්වයි. කරුණාකර Chrome හෝ Edge භාවිතා කරන්න.",
            permissionDenied:
                "මයික්‍රොෆෝන අවසරය ප්‍රතික්ෂේප විය. බ්‍රවුසර සැකසුම්වලින් අවසර දෙන්න.",
            mute: "නිහඬ කරන්න",
            unmute: "ශබ්දය දමන්න",
            startListening: "සවන් දීම අරඹන්න",
            stopSession: "නවත්වන්න",
            close: "හඬ මාදිලියෙන් පිටවන්න",
            transcriptPlaceholder: "ඔබ කතා කරන වචන මෙහි දිස්වනු ඇත..."
        },

        camera: {
            title: "ලේඛන ඡායාරූපයක් ගන්න",
            subtitle: "ගන්නා ඡායාරූප ඔබේ බ්‍රවුසරයේ පමණක් පවතී.",
            starting: "කැමරා අවසරය ඉල්ලමින්...",
            capture: "ඡායාරූපය ගන්න",
            retake: "නැවත ගන්න",
            usePhoto: "ඡායාරූපය අමුණන්න",
            cancel: "අවලංගු කරන්න",
            permissionDenied:
                "කැමරා අවසරය ප්‍රතික්ෂේප විය. ඔබට ගොනු උඩුගත කිරීම භාවිතා කළ හැක.",
            unavailable: "මෙම උපාංගයේ කැමරාවක් හමු නොවීය."
        },

        attachment: {
            invalidFile: "වලංගු නොවන ගොනුවකි.",
            emptyFile: "තෝරාගත් ගොනුව හිස්ය.",
            tooLarge: "ගොනුව 5 MB සීමාව ඉක්මවයි.",
            unsupportedType:
                "සහාය නොදක්වන ගොනු වර්ගයකි. අවසර: PDF, DOC, DOCX, TXT, JPG, PNG, WEBP.",
            signatureMismatch:
                "ගොනුවේ අන්තර්ගතය ප්‍රකාශිත ආකෘතියට නොගැලපෙන බැවින් ප්‍රතික්ෂේප විය.",
            readFailed: "ගොනුව පරීක්ෂා කිරීමට නොහැකි විය.",
            maxReached: "එක් පණිවිඩයකට උපරිම ගොනු 4 ක් පමණි.",
            added: "පෙරදසුන සඳහා ගොනුව අමුණන ලදී."
        },

        modals: {
            close: "වසන්න",
            cancel: "අවලංගු කරන්න",
            confirm: "තහවුරු කරන්න",
            deleteTitle: "සංවාදය මකන්නද?",
            deleteMessage: "මෙමගින් බ්‍රවුසරයේ දේශීය ගබඩාවෙන් සංවාදය ඉවත් වේ.",
            renameTitle: "සංවාදයේ නම වෙනස් කරන්න",
            renameLabel: "සංවාදයේ මාතෘකාව",
            settingsTitle: "සැකසුම් සහ ප්‍රවේශ්‍යතාව",
            languageLabel: "අතුරුමුහුණත් සහ සහායක භාෂාව",
            highContrastLabel: "ඉහළ වෙනස (High contrast)",
            fontScaleLabel: "විශාල පැහැදිලි අකුරු",
            reducedMotionLabel: "සජීවීකරණ අඩු කරන්න",
            customInstructionsLabel: "අභිරුචි මගපෙන්වීම් විලාසය (දේශීයව පමණි)",
            customInstructionsPlaceholder:
                "උදා: කෙටි කරුණු ලෙස පිළිතුරු ලබා දෙන්න...",
            clearDataLabel: "සියලු දේශීය ආදර්ශන දත්ත මකන්න",
            clearDataButton: "දේශීය දත්ත මකන්න",
            clearDataConfirm: "සියලු දේශීය සංවාද සහ සැකසුම් මකා දමන ලදී.",
            aboutTitle: "හරි මග AI සහ පෞද්ගලිකත්වය ගැන",
            aboutBody:
                "හරි මග AI යනු ශ්‍රී ලංකාවේ රාජ්‍ය සේවා තොරතුරු සඳහා ස්වාධීන ඉදිරිපස (frontend) ආදර්ශනයකි. මෙය නිල රාජ්‍ය වෙබ් අඩවියක් නොවන අතර අයදුම්පත් ඉදිරිපත් කිරීම, ලේඛන සත්‍යාපනය හෝ බාහිර සේවාදායක වෙත ගොනු යැවීම සිදු නොකරයි."
        }
    },

    ta: {
        appName: "ஹரி மக AI",
        appSubtitle: "பொதுச் சேவை வழிகாட்டி",
        independentBadge: "சுயாதீன தகவல் வழிகாட்டி • அதிகாரப்பூர்வ அரசு இணையதளம் அல்ல",
        statusReady: "முன்னோட்ட முறை தயார்",
        statusThinking: "தகவல் தயாராகிறது...",
        statusResponding: "பதில் உருவாக்கப்படுகிறது...",
        statusOffline: "ஆஃப்லைன் (உள்ளூர் முறை)",
        skipToInput: "செய்தி உள்ளீட்டிற்குச் செல்லவும்",

        sidebar: {
            newChat: "புதிய உரையாடல்",
            searchChats: "உரையாடல்களைத் தேடு",
            searchPlaceholder: "உரையாடல்களைத் தேடு...",
            pinned: "பொருத்தப்பட்டவை",
            recent: "சமீபத்தியவை",
            emptyTitle: "உரையாடல்கள் இல்லை",
            emptyDesc: "உங்கள் மாதிரி உரையாடல்கள் இந்த உலாவியில் மட்டுமே சேமிக்கப்படும்.",
            noSearchMatches: "பொருத்தமான உரையாடல்கள் இல்லை.",
            helpAbout: "விவரம் மற்றும் தனியுரிமை",
            settings: "அமைப்புகள்",
            guestUser: "குடிமகன் விருந்தினர்",
            demoAccount: "உள்ளூர் மாதிரி முறை",
            collapse: "பக்கப்பட்டியைச் சுருக்கு",
            expand: "பக்கப்பட்டியை விரிவாக்கு",
            close: "பக்கப்பட்டியை மூடு",
            pin: "பொருத்து",
            unpin: "பொருத்தலை நீக்கு",
            rename: "பெயர் மாற்று",
            delete: "நீக்கு",
            renamedToast: "உரையாடல் பெயர் மாற்றப்பட்டது.",
            deletedToast: "உரையாடல் நீக்கப்பட்டது."
        },

        header: {
            openSidebar: "பக்கப்பட்டியைத் திற",
            toggleSmartAccess: "Smart Access காட்டு/மறை",
            language: "மொழி",
            moreOptions: "மேலும் விருப்பங்கள்",
            exportChat: "உரையாடலைப் பதிவிறக்கு",
            clearChat: "அனைத்து உள்ளூர் உரையாடல்களையும் அழி",
            savedResponses: "சேமித்த சேவைகளைப் பார்",
            aboutPlatform: "ஹரி மக AI பற்றி"
        },

        welcome: {
            eyebrow: "சுயாதீன இலங்கை பொதுச் சேவை வழிகாட்டி",
            headlineTop: "இன்று நான் உங்களுக்கு எப்படி",
            headlineAccent: "உதவ முடியும்?",
            description:
                "இலங்கை பொதுச் சேவைகளுக்கான உங்கள் அறிவார்ந்த வழிகாட்டி. தேவையான ஆவணங்கள், படிப்படியான செயல்முறை மற்றும் சேவை இடங்களை அறிந்து கொள்ளுங்கள்.",
            categoriesTitle: "பிரபலமான சேவை வழிகாட்டிகள்",
            categoriesSubtitle: "செயல்முறை மாதிரியைத் தொடங்க ஒன்றைத் தேர்ந்தெடுக்கவும்",
            trustNote:
                "மாதிரி முறை: அதிகாரப்பூர்வ கட்டணங்கள், கால அளவு மற்றும் நடைமுறைகளைத் தொடர்புடைய அரசு அலுவலகங்களில் உறுதிப்படுத்தவும்.",
            prompts: [
                {
                    id: "nic",
                    icon: "fa-solid fa-id-card",
                    tone: "blue",
                    title: "தேசிய அடையாள அட்டை",
                    subtitle: "புதிய விண்ணப்பம் & புதுப்பித்தல்",
                    prompt: "தேசிய அடையாள அட்டைக்கு (NIC) எவ்வாறு விண்ணப்பிப்பது?"
                },
                {
                    id: "passport",
                    icon: "fa-solid fa-passport",
                    tone: "purple",
                    title: "கடவுச்சீட்டு சேவைகள்",
                    subtitle: "ஆவணங்கள் & விண்ணப்பப் பயணம்",
                    prompt: "கடவுச்சீட்டுக்கு தேவையான ஆவணங்கள் யாவை?"
                },
                {
                    id: "birth",
                    icon: "fa-solid fa-file-lines",
                    tone: "cyan",
                    title: "பிறப்புச் சான்றிதழ்",
                    subtitle: "சான்றளிக்கப்பட்ட நகல்கள் & பதிவு",
                    prompt: "பிறப்புச் சான்றிதழை எவ்வாறு பெறுவது?"
                },
                {
                    id: "tin",
                    icon: "fa-solid fa-receipt",
                    tone: "emerald",
                    title: "TIN வரி பதிவு",
                    subtitle: "வரி செலுத்துவோர் அடையாள எண்",
                    prompt: "TIN எண்ணுக்கு எவ்வாறு பதிவு செய்வது?"
                },
                {
                    id: "driving",
                    icon: "fa-solid fa-car",
                    tone: "amber",
                    title: "சாரதி அனுமதிப்பத்திரம்",
                    subtitle: "புதிய விண்ணப்பம் & மருத்துவ சோதனை",
                    prompt: "சாரதி அனுமதிப்பத்திரத்திற்கு எவ்வாறு விண்ணப்பிப்பது?"
                },
                {
                    id: "police",
                    icon: "fa-solid fa-shield-halved",
                    tone: "rose",
                    title: "பொலிஸ் நற்சான்றிதழ்",
                    subtitle: "தகுதி மற்றும் விண்ணப்பப் படிகள்",
                    prompt: "பொலிஸ் நற்சான்றிதழை எவ்வாறு பெறுவது?"
                }
            ]
        },

        composer: {
            placeholder: "இலங்கை பொதுச் சேவை பற்றி கேளுங்கள்...",
            attachFile: "ஆவணம் அல்லது படத்தை இணைக்கவும்",
            openCamera: "கேமரா மூலம் படம் எடுக்கவும்",
            voiceInput: "குரல் உள்ளீடு",
            voiceMode: "முழுத் திரை குரல் முறை",
            send: "அனுப்பு",
            stop: "நிறுத்து",
            disclaimer:
                "ஹரி மக AI (மாதிரி) உள்ளூரில் சேமிக்கப்படும் மாதிரி வழிகாட்டலை வழங்குகிறது. கோப்புகள் எந்த சேவையகத்திற்கும் அனுப்பப்படாது.",
            demoNotice:
                "மாதிரி முறை: கோப்புகள் உள்ளூரில் மட்டுமே காட்டப்படும் — சேவையக பதிவேற்றமோ OCR சரிபார்ப்போ இல்லை.",
            dropHint: "PDF, DOCX, TXT அல்லது படக் கோப்புகளை இங்கே விடவும் (அதிகபட்சம் 5 MB)"
        },

        messages: {
            you: "நீங்கள்",
            assistant: "ஹரி மக AI",
            demoTag: "மாதிரி வழிகாட்டல்",
            copy: "நகலெடு",
            copied: "நகலெடுக்கப்பட்டது",
            regenerate: "மீண்டும் உருவாக்கு",
            readAloud: "சத்தமாக வாசி",
            stopReading: "வாசிப்பை நிறுத்து",
            helpful: "பயனுள்ளது",
            notHelpful: "பயனற்றது",
            retry: "மீண்டும் முயற்சி",
            stopped: "பதில் உருவாக்கம் நிறுத்தப்பட்டது.",
            scrollToBottom: "சமீபத்திய செய்திகளுக்குச் செல்",
            attachmentsLabel: "உள்ளூரில் இணைக்கப்பட்டது"
        },

        responses: {
            demoDisclaimer:
                "மாதிரி வழிகாட்டல் — முன்னோட்டத்திற்காக மட்டுமே. எப்போதும் தொடர்புடைய அலுவலகத்தில் விதிகளை உறுதிப்படுத்தவும்.",
            verifiedLabel: "மாதிரி குறிப்பு",
            unverifiedLabel: "மதிப்பீடு / மாதிரி",
            requiredBadge: "அவசியம்",
            optionalBadge: "விருப்பம்",
            saveService: "சேவையைச் சேமி",
            savedService: "சேமிக்கப்பட்டது",
            viewDetails: "விவரங்கள் காண்க",
            stepLabel: "படி",
            saveJourney: "பயணத்தைச் சேமி",
            journeySaved: "சேமிக்கப்பட்டது",
            nextStep: "அடுத்த படி",
            prevStep: "முந்தைய படி",
            markComplete: "முடிந்ததாகக் குறி",
            completed: "முடிந்தது",
            progressLabel: "முன்னேற்றம்",
            nextActionsTitle: "பரிந்துரைக்கப்பட்ட அடுத்த படிகள்",
            documentsTitle: "ஆவண சரிபார்ப்புப் பட்டியல்",
            servicesTitle: "தொடர்புடைய சேவை வழிகாட்டிகள்",
            noticesTitle: "முக்கிய தகவல்",
            officeTitle: "தொடர்புடைய அலுவலகத் தகவல் (மாதிரி)",
            sourcesTitle: "குறிப்பு ஆதாரங்கள்"
        },

        smartAccess: {
            eyebrow: "சூழல் உதவியாளர்",
            title: "Smart Access",
            close: "Smart Access மூடு",
            emptyTitle: "உங்கள் சேவை மையம்",
            emptyDesc:
                "செயல்முறைப் படிகள், ஆவணப் பட்டியல் மற்றும் சேமித்த சேவைகளைப் பார்க்க உரையாடலைத் தொடங்குங்கள்.",
            journeyTitle: "செயலில் உள்ள விண்ணப்பப் பயணம்",
            documentsTitle: "தேவையான ஆவணங்கள்",
            savedTitle: "சேமித்த சேவைகள்",
            quickServicesTitle: "விரைவு சேவை குறுக்குவழிகள்",
            noSaved: "சேமித்த சேவைகள் இன்னும் இல்லை."
        },

        voice: {
            title: "ஹரி மக குரல் முறை",
            subtitle: "உலாவி குரல் மாதிரி",
            listening: "கேட்கிறது... தெளிவாகப் பேசுங்கள்",
            speaking: "வழிகாட்டலை வாசிக்கிறது...",
            processing: "பதில் தயாராகிறது...",
            idle: "பேச மைக்ரோஃபோனை அழுத்தவும்",
            muted: "மைக்ரோஃபோன் முடக்கப்பட்டது",
            unsupported:
                "இந்த உலாவி குரல் அங்கீகாரத்தை ஆதரிக்கவில்லை. Chrome அல்லது Edge பயன்படுத்தவும்.",
            permissionDenied:
                "மைக்ரோஃபோன் அனுமதி மறுக்கப்பட்டது. உலாவி அமைப்புகளில் அனுமதியை இயக்கவும்.",
            mute: "முடக்கு",
            unmute: "இயக்கு",
            startListening: "கேட்கத் தொடங்கு",
            stopSession: "நிறுத்து",
            close: "குரல் முறையிலிருந்து வெளியேறு",
            transcriptPlaceholder: "உங்கள் நேரடி பேச்சு இங்கே தோன்றும்..."
        },

        camera: {
            title: "ஆவணப் புகைப்படம் எடு",
            subtitle: "எடுக்கப்பட்ட படங்கள் உங்கள் உலாவியில் மட்டுமே இருக்கும்.",
            starting: "கேமரா அனுமதி கோருகிறது...",
            capture: "படம் எடு",
            retake: "மீண்டும் எடு",
            usePhoto: "படத்தை இணை",
            cancel: "ரத்து செய்",
            permissionDenied:
                "கேமரா அனுமதி மறுக்கப்பட்டது. அதற்குப் பதிலாக படக் கோப்பை பதிவேற்றலாம்.",
            unavailable: "இந்த சாதனத்தில் கேமரா கண்டறியப்படவில்லை."
        },

        attachment: {
            invalidFile: "செல்லுபடியாகாத கோப்பு.",
            emptyFile: "தேர்ந்தெடுக்கப்பட்ட கோப்பு காலியாக உள்ளது.",
            tooLarge: "கோப்பு 5 MB வரம்பை மீறுகிறது.",
            unsupportedType:
                "ஆதரிக்கப்படாத கோப்பு வகை. அனுமதி: PDF, DOC, DOCX, TXT, JPG, PNG, WEBP.",
            signatureMismatch:
                "கோப்பின் உள்ளடக்கம் அதன் வடிவத்துடன் பொருந்தாததால் நிராகரிக்கப்பட்டது.",
            readFailed: "கோப்பைப் பரிசோதிக்க முடியவில்லை.",
            maxReached: "ஒரு செய்திக்கு அதிகபட்சம் 4 கோப்புகள் மட்டுமே.",
            added: "முன்னோட்டத்திற்காக கோப்பு இணைக்கப்பட்டது."
        },

        modals: {
            close: "மூடு",
            cancel: "ரத்து செய்",
            confirm: "உறுதி செய்",
            deleteTitle: "உரையாடலை நீக்கவா?",
            deleteMessage: "இது உங்கள் உலாவியின் உள்ளூர் சேமிப்பகத்திலிருந்து உரையாடலை நீக்கும்.",
            renameTitle: "உரையாடல் பெயரை மாற்று",
            renameLabel: "உரையாடல் தலைப்பு",
            settingsTitle: "அமைப்புகள் & அணுகல் வசதி",
            languageLabel: "இடைமுகம் & உதவியாளர் மொழி",
            highContrastLabel: "உயர் மாறுபாடு (High contrast)",
            fontScaleLabel: "பெரிய எழுத்து அளவு",
            reducedMotionLabel: "அசைவுகளைக் குறை",
            customInstructionsLabel: "தனிப்பயன் வழிகாட்டுதல் (உள்ளூர் மட்டும்)",
            customInstructionsPlaceholder: "எ.கா: சுருக்கமான குறிப்புகளாகக் காட்டு...",
            clearDataLabel: "அனைத்து உள்ளூர் மாதிரி தரவையும் அழி",
            clearDataButton: "உள்ளூர் தரவை அழி",
            clearDataConfirm: "அனைத்து உள்ளூர் உரையாடல்களும் அமைப்புகளும் அழிக்கப்பட்டன.",
            aboutTitle: "ஹரி மக AI & தனியுரிமை பற்றி",
            aboutBody:
                "ஹரி மக AI என்பது இலங்கை பொதுச் சேவைத் தகவல்களுக்கான சுயாதீன முகப்பு (frontend) மாதிரியாகும். இது அதிகாரப்பூர்வ அரசு இணையதளம் அல்ல; விண்ணப்பங்களைச் சமர்ப்பிக்கவோ, ஆவணங்களைச் சரிபார்க்கவோ, அல்லது கோப்புகளை வெளி சேவையகங்களுக்கு அனுப்பவோ செய்யாது."
        }
    }
};
