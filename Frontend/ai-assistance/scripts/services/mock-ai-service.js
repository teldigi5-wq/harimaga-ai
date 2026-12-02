/* ==========================================================
   HARI MAGA AI
   FRONTEND MOCK AI SERVICE (Demonstration Data Only)

   IMPORTANT:
   - Strictly frontend demonstration responses.
   - Does NOT connect to any backend, external AI API, or
     government database.
   - Sample workflows clearly remind citizens to verify
     current fees, forms, and procedures with official offices.
   ========================================================== */

const CATALOG = [
    {
        id: "nic",
        keywords: ["nic", "identity card", "national id", "හැඳුනුම්පත", "அடையாள அட்டை"],
        category: { en: "Civil Identity", si: "පුද්ගල අනන්‍යතාව", ta: "குடிமை அடையாளம்" },
        title: {
            en: "National Identity Card (NIC) Guidance",
            si: "ජාතික හැඳුනුම්පත් (NIC) මාර්ගෝපදේශය",
            ta: "தேசிய அடையாள அட்டை (NIC) வழிகாட்டி"
        },
        serviceType: { en: "Application & Renewal", si: "නව අයදුම්පත් සහ අලුත් කිරීම", ta: "புதிய விண்ணப்பம் & புதுப்பித்தல்" },
        estimateNote: {
            en: "Processing time depends on normal vs. one-day service channels (verify locally).",
            si: "සාමාන්‍ය හෝ එක්දින සේවා මත කාලසීමාව වෙනස් වේ (නිල වශයෙන් තහවුරු කර ගන්න).",
            ta: "சாதாரண அல்லது ஒரு நாள் சேவையைப் பொறுத்து கால அளவு மாறுபடும்."
        },
        office: {
            name: "Department for Registration of Persons (Sample Reference)",
            channel: "Divisional Secretariat / Grama Niladhari Division",
            note: "Initial applications typically begin through your Grama Niladhari and Divisional Secretariat."
        },
        url: "https://drp.gov.lk",
        summary: {
            en: "### National Identity Card (NIC) – Sample Guidance\n\nCitizens aged **15 years and above** generally initiate a first-time NIC application through their **Grama Niladhari (GN)** and **Divisional Secretariat**, or follow renewal/replacement instructions for lost or damaged cards.\n\n- **Verification note:** Always confirm exact form codes, stamp fees, and studio photo rules with your Divisional Secretariat before submitting.",
            si: "### ජාතික හැඳුනුම්පත (NIC) – නියැදි මාර්ගෝපදේශය\n\nවයස **අවුරුදු 15 සහ ඊට වැඩි** පුරවැසියන් සාමාන්‍යයෙන් ඔබේ **ග්‍රාම නිලධාරී** සහ **ප්‍රාදේශීය ලේකම් කාර්යාලය** හරහා මූලික අයදුම් කිරීම ආරම්භ කරයි.\n\n- **සටහන:** නිල අයදුම්පත් කේත, ගාස්තු සහ ඡායාරූප නීති ඉදිරිපත් කිරීමට පෙර කාර්යාලයෙන් තහවුරු කර ගන්න.",
            ta: "### தேசிய அடையாள அட்டை (NIC) – மாதிரி வழிகாட்டல்\n\n**15 வயது மற்றும் அதற்கு மேற்பட்ட** குடிமக்கள் பொதுவாக தங்கள் **கிராம நிலதாரி** மற்றும் **பிரதேச செயலகம்** ஊடாக முதல் விண்ணப்பத்தைத் தொடங்குவார்கள்.\n\n- **குறிப்பு:** சமர்ப்பிப்பதற்கு முன் அதிகாரப்பூர்வ படிவங்கள், கட்டணங்கள் மற்றும் புகைப்பட விதிகளை உறுதிப்படுத்தவும்."
        },
        documents: [
            {
                id: "nic-app-form",
                name: "Application Form (via Grama Niladhari / Divisional Secretariat)",
                description: "Completed and certified through your local Grama Niladhari division.",
                required: true
            },
            {
                id: "nic-birth-cert",
                name: "Original Birth Certificate / Certified Extract",
                description: "Used to verify full name, date of birth, and place of birth.",
                required: true
            },
            {
                id: "nic-photo",
                name: "ICAO-Standard Studio Photograph Voucher",
                description: "Digital photograph obtained from an authorized photo studio.",
                required: true
            },
            {
                id: "nic-supporting",
                name: "Supporting Residence / Police Report (if replacement)",
                description: "Required in cases such as lost NIC replacement or name amendments.",
                required: false
            }
        ],
        journey: {
            id: "journey-nic",
            title: "NIC Application Journey (Sample)",
            steps: [
                {
                    title: "Confirm Eligibility & Application Type",
                    description: "Identify whether you are applying for a first-time NIC, renewal, or lost-card replacement."
                },
                {
                    title: "Prepare Birth Certificate & Studio Photo",
                    description: "Obtain a certified birth certificate copy and studio photo receipt meeting current specifications."
                },
                {
                    title: "Certify via Grama Niladhari",
                    description: "Meet your area Grama Niladhari to verify residential details and endorse the application."
                },
                {
                    title: "Submit at Divisional Secretariat / DRP",
                    description: "Lodge your verified application at the Divisional Secretariat NIC unit or relevant DRP counter."
                },
                {
                    title: "Track & Collect Card",
                    description: "Keep the acknowledgement slip safely to follow status or collect your issued NIC."
                }
            ]
        },
        notices: [
            {
                variant: "warning",
                title: "Verify Photo & Form Rules Locally",
                text: "Photo background, studio authorization, and Divisional Secretariat counters can vary. Confirm current requirements before visiting."
            },
            {
                variant: "info",
                title: "Lost NIC Replacement",
                text: "If replacing a lost card, a police complaint extract is commonly requested alongside identity verification."
            }
        ]
    },
    {
        id: "passport",
        keywords: ["passport", "travel document", "immigration", "විදේශ ගමන්", "கடவுச்சீட்டு"],
        category: { en: "Travel & Immigration", si: "සංචාරක සහ ආගමන", ta: "பயணம் & குடிவரவு" },
        title: {
            en: "Sri Lankan Passport Guidance",
            si: "ශ්‍රී ලංකා විදේශ ගමන් බලපත්‍ර මාර්ගෝපදේශය",
            ta: "இலங்கை கடவுச்சீட்டு வழிகாட்டி"
        },
        serviceType: { en: "New / Renewal", si: "නව / අලුත් කිරීම", ta: "புதியது / புதுப்பித்தல்" },
        estimateNote: {
            en: "Appointment rules and normal vs. one-day channels vary; verify with the Department of Immigration & Emigration.",
            si: "වේලාව වෙන්කිරීම සහ සාමාන්‍ය/එක්දින සේවා විස්තර ආගමන විගමන දෙපාර්තමේන්තුවෙන් තහවුරු කර ගන්න.",
            ta: "நேர முன்பதிவு மற்றும் சாதாரண/ஒரு நாள் சேவை விவரங்களை குடிவரவுத் திணைக்களத்தில் உறுதிப்படுத்தவும்."
        },
        office: {
            name: "Department of Immigration and Emigration (Sample Reference)",
            channel: "Head Office (Battaramulla) & Regional Offices / Online Appointment Portal",
            note: "Check whether prior appointment booking or biometric enrollment applies to your application."
        },
        url: "https://www.immigration.gov.lk",
        summary: {
            en: "### Sri Lankan Passport – Sample Guidance\n\nWhether applying for an **All-Countries** passport for the first time or renewing an existing booklet, applicants prepare original identity documents, studio photo confirmation, and submit biometrics.\n\n- **Verification note:** Current appointment availability, passport fees, and regional office counters must be verified directly with the Department of Immigration and Emigration.",
            si: "### විදේශ ගමන් බලපත්‍රය – නියැදි මාර්ගෝපදේශය\n\nපළමු වරට විදේශ ගමන් බලපත්‍රයක් සඳහා අයදුම් කිරීමේදී හෝ අලුත් කිරීමේදී මුල් අනන්‍යතා ලේඛන, ඡායාරූප රිසිට්පත සහ ජෛවමිතික දත්ත (fingerprints) ලබාදීම සාමාන්‍යයෙන් අවශ්‍ය වේ.\n\n- **සටහන:** වර්තමාන ගාස්තු සහ වේලාව වෙන්කිරීමේ නීති නිල දෙපාර්තමේන්තු මූලාශ්‍රවලින් තහවුරු කර ගන්න.",
            ta: "### இலங்கை கடவுச்சீட்டு – மாதிரி வழிகாட்டல்\n\nமுதல் முறையாக கடவுச்சீட்டு விண்ணப்பிக்கும்போதும் அல்லது புதுப்பிக்கும்போதும் அசல் அடையாள ஆவணங்கள், புகைப்பட இரசீது மற்றும் பயோமெட்ரிக் பதிவு தேவைப்படும்.\n\n- **குறிப்பு:** கட்டணங்கள் மற்றும் நேர முன்பதிவு விதிகளை குடிவரவுத் திணைக்களத்துடன் உறுதிப்படுத்தவும்."
        },
        documents: [
            {
                id: "pp-nic",
                name: "Valid National Identity Card (NIC)",
                description: "Original NIC plus clear photocopy (or relevant guardian ID for minors).",
                required: true
            },
            {
                id: "pp-birth",
                name: "Original Birth Certificate",
                description: "Official original birth certificate issued by the Registrar General's Department.",
                required: true
            },
            {
                id: "pp-photo",
                name: "Authorized Photo Studio Receipt",
                description: "Digital photograph uploaded by an approved studio with printed acknowledgment.",
                required: true
            },
            {
                id: "pp-old",
                name: "Previous Passport (if renewing)",
                description: "Required when renewing or replacing an existing travel document.",
                required: false
            }
        ],
        journey: {
            id: "journey-passport",
            title: "Passport Application Journey (Sample)",
            steps: [
                {
                    title: "Prepare Required Documents",
                    description: "Gather your original NIC, original Birth Certificate, and studio photo slip."
                },
                {
                    title: "Complete the Application",
                    description: "Fill out the passport application form accurately and review any online appointment step."
                },
                {
                    title: "Visit the Relevant Office",
                    description: "Attend the Head Office or designated regional office with originals and copies."
                },
                {
                    title: "Complete Biometric & Document Verification",
                    description: "Submit fingerprints, verify originals at the counter, and complete any required fee payment there."
                },
                {
                    title: "Track or Collect the Passport",
                    description: "Use your receipt reference to track status or collect your passport as instructed."
                }
            ]
        },
        notices: [
            {
                variant: "warning",
                title: "Name Consistency Check",
                text: "Ensure names on your Birth Certificate and NIC match. Discrepancies can delay processing."
            },
            {
                variant: "neutral",
                title: "Minor Applicants",
                text: "Applications for children under 16 typically require parental consent letters and copies of both parents' NICs/passports."
            }
        ]
    },
    {
        id: "birth",
        keywords: ["birth certificate", "birth copy", "උප්පැන්න", "பிறப்பு"],
        category: { en: "Civil Registration", si: "සිවිල් ලියාපදිංචිය", ta: "சிவில் பதிவு" },
        title: {
            en: "Birth Certificate Copy & Registration",
            si: "උප්පැන්න සහතික පිටපත් සහ ලියාපදිංචිය",
            ta: "பிறப்புச் சான்றிதழ் & பதிவு"
        },
        serviceType: { en: "Certified Copy / Registration", si: "සහතික කළ පිටපත්", ta: "சான்றளிக்கப்பட்ட நகல்" },
        estimateNote: {
            en: "Availability of e-BMD digital copies depends on whether the record is digitized at your Divisional Secretariat.",
            si: "ප්‍රාදේශීය ලේකම් කාර්යාලයේ දත්ත පද්ධතිය අනුව පිටපත් ලබාගැනීමේ වේගය වෙනස් විය හැක.",
            ta: "பிரதேச செயலகப் பதிவுகளைப் பொறுத்து சான்றளிக்கப்பட்ட நகல் வழங்கும் நேரம் மாறுபடும்."
        },
        office: {
            name: "Registrar General's Department / Divisional Secretariat",
            channel: "Divisional Secretariat (Births, Marriages & Deaths Division)",
            note: "Certified copies can often be requested from the Divisional Secretariat where the birth was registered or via digitized e-BMD counters."
        },
        url: "https://www.rgd.gov.lk",
        summary: {
            en: "### Birth Certificate – Sample Guidance\n\nCitizens requesting a **certified copy** of an existing birth certificate apply through the **Divisional Secretariat** (BMD unit) holding the original register or an authorized digitized counter.\n\n- **Verification note:** Confirm stamp/copy fees and whether the record is digitized before visiting.",
            si: "### උප්පැන්න සහතිකය – නියැදි මාර්ගෝපදේශය\n\nපවතින උප්පැන්න සහතිකයක **සහතික කළ පිටපතක්** ලබා ගැනීමට උපත ලියාපදිංචි කළ **ප්‍රාදේශීය ලේකම් කාර්යාලයේ** උපත්, විවාහ හා මරණ අංශයට අයදුම් කළ හැක.",
            ta: "### பிறப்புச் சான்றிதழ் – மாதிரி வழிகாட்டல்\n\nஏற்கனவே உள்ள பிறப்புச் சான்றிதழின் **சான்றளிக்கப்பட்ட நகலை** பெற, பிறப்புப் பதிவு செய்யப்பட்ட **பிரதேச செயலகத்தின்** BMD பிரிவில் விண்ணப்பிக்கலாம்."
        },
        documents: [
            {
                id: "bc-request",
                name: "Application for Search / Certified Copy",
                description: "Includes full name, date of birth, hospital/place of birth, and parents' names.",
                required: true
            },
            {
                id: "bc-id",
                name: "Applicant's NIC or Valid ID",
                description: "Required to verify the identity of the person requesting the copy.",
                required: true
            },
            {
                id: "bc-old",
                name: "Reference Number or Old Copy (if available)",
                description: "Greatly speeds up register lookup if the certificate number is known.",
                required: false
            }
        ],
        journey: {
            id: "journey-birth",
            title: "Birth Certificate Copy Journey (Sample)",
            steps: [
                {
                    title: "Gather Registration Details",
                    description: "Note the birth date, Divisional Secretariat division, and any previous certificate number."
                },
                {
                    title: "Complete Copy Request Form",
                    description: "Fill out the search/certified-copy request form clearly."
                },
                {
                    title: "Submit at Divisional Secretariat BMD Unit",
                    description: "Present your NIC and request form at the relevant counter."
                },
                {
                    title: "Collect Certified Copy",
                    description: "Receive your stamped certified extract once the register search is completed."
                }
            ]
        },
        notices: [
            {
                variant: "info",
                title: "Original Details Speed Up Search",
                text: "Knowing the exact Divisional Secretariat division and registration year reduces manual register search delays."
            }
        ]
    },
    {
        id: "tin",
        keywords: ["tin", "tax", "inland revenue", "ird", "බදු", "வரி"],
        category: { en: "Taxation & Revenue", si: "බදු සහ ආදායම්", ta: "வரி & வருவாய்" },
        title: {
            en: "Taxpayer Identification Number (TIN) Guidance",
            si: "බදු හඳුනාගැනීමේ අංකය (TIN) මාර්ගෝපදේශය",
            ta: "வரி செலுத்துவோர் அடையாள எண் (TIN) வழிகாட்டி"
        },
        serviceType: { en: "Citizen Registration", si: "පුරවැසි ලියාපදිංචිය", ta: "குடிமகன் பதிவு" },
        estimateNote: {
            en: "Online registration via the Inland Revenue e-Services portal or regional offices; confirm current rules directly with IRD.",
            si: "දේශීය ආදායම් දෙපාර්තමේන්තු (IRD) මාර්ගගත පද්ධතිය හෝ ප්‍රාදේශීය කාර්යාල මගින් විස්තර තහවුරු කර ගන්න.",
            ta: "உள்நாட்டு இறைவரித் திணைக்கள (IRD) இணையதளம் அல்லது பிராந்திய அலுவலகங்களில் தற்போதைய விதிகளை உறுதிப்படுத்தவும்."
        },
        office: {
            name: "Inland Revenue Department (IRD) (Sample Reference)",
            channel: "IRD e-Services Portal / Head Office & Regional Offices",
            note: "Individual citizens generally use NIC details and contact information during registration."
        },
        url: "https://www.ird.gov.lk",
        summary: {
            en: "### TIN Registration – Sample Guidance\n\nA **Taxpayer Identification Number (TIN)** is issued by the **Inland Revenue Department (IRD)** to individuals and entities.\n\n- **Verification note:** Always check the official IRD portal for current eligibility rules, thresholds, and online registration steps.",
            si: "### TIN ලියාපදිංචිය – නියැදි මාර්ගෝපදේශය\n\n**දේශීය ආදායම් දෙපාර්තමේන්තුව (IRD)** මගින් පුද්ගලයින් සහ ආයතන සඳහා TIN අංක නිකුත් කෙරේ.\n\n- **සටහන:** වත්මන් සුදුසුකම් සහ මාර්ගගත පියවර නිල IRD වෙබ් අඩවියෙන් තහවුරු කර ගන්න.",
            ta: "### TIN பதிவு – மாதிரி வழிகாட்டல்\n\n**உள்நாட்டு இறைவரித் திணைக்களம் (IRD)** தனிநபர்கள் மற்றும் நிறுவனங்களுக்கு TIN எண்ணை வழங்குகிறது.\n\n- **குறிப்பு:** தற்போதைய தகுதி மற்றும் இணையப் பதிவு படிகளை அதிகாரப்பூர்வ IRD தளத்தில் உறுதிப்படுத்தவும்."
        },
        documents: [
            {
                id: "tin-nic",
                name: "National Identity Card (NIC) / Passport",
                description: "Clear scan or details of your valid NIC (for Sri Lankan citizens).",
                required: true
            },
            {
                id: "tin-contact",
                name: "Active Email & Mobile Number",
                description: "Used for verification notices and portal login credentials.",
                required: true
            },
            {
                id: "tin-address",
                name: "Proof of Residential Address",
                description: "Utility bill or bank statement if requested for address confirmation.",
                required: false
            }
        ],
        journey: {
            id: "journey-tin",
            title: "TIN Registration Journey (Sample)",
            steps: [
                {
                    title: "Prepare Identity & Contact Details",
                    description: "Ensure your NIC, permanent address, email, and mobile number are ready."
                },
                {
                    title: "Access IRD Registration Channel",
                    description: "Review registration instructions on the official Inland Revenue Department portal or office."
                },
                {
                    title: "Submit Application & Supporting Copies",
                    description: "Enter accurate personal details and upload/attach requested identification if prompted."
                },
                {
                    title: "Save Your TIN Certificate",
                    description: "Store your issued TIN reference securely once confirmed by IRD."
                }
            ]
        },
        notices: [
            {
                variant: "warning",
                title: "Protect Personal Credentials",
                text: "Do not share your IRD portal PIN or passwords on unofficial websites or third-party chats."
            }
        ]
    },
    {
        id: "driving",
        keywords: ["driving", "licence", "license", "dmt", "motor traffic", "රියදුරු", "சாரதி"],
        category: { en: "Transport & Licensing", si: "ප්‍රවාහන සහ බලපත්‍ර", ta: "போக்குவரத்து & உரிமம்" },
        title: {
            en: "Driving Licence Application Guidance",
            si: "රියදුරු බලපත්‍ර මාර්ගෝපදේශය",
            ta: "சாரதி அனுமதிப்பத்திர வழிகாட்டி"
        },
        serviceType: { en: "New Licence / Renewal", si: "නව බලපත්‍ර / අලුත් කිරීම", ta: "புதிய உரிமம் / புதுப்பித்தல்" },
        estimateNote: {
            en: "Written exam, learner period, and practical trial schedules depend on the Department of Motor Traffic.",
            si: "ලිඛිත පරීක්ෂණ සහ ප්‍රායෝගික පරීක්ෂණ දින මෝටර් රථ ප්‍රවාහන දෙපාර්තමේන්තුව මගින් තීරණය වේ.",
            ta: "எழுத்து மற்றும் செய்முறைத் தேர்வு அட்டவணைகள் மோட்டார் போக்குவரத்துத் திணைக்களத்தைப் பொறுத்தது."
        },
        office: {
            name: "Department of Motor Traffic (DMT) & NTMI (Sample Reference)",
            channel: "DMT Head Office (Werahera) / District Offices & NTMI Medical Centers",
            note: "Medical fitness certificates are obtained from the National Transport Medical Institute (NTMI)."
        },
        url: "https://dmt.gov.lk",
        summary: {
            en: "### Driving Licence – Sample Guidance\n\nApplying for a new driving licence typically involves a **medical fitness certificate (NTMI)**, **written theory test**, **learner permit**, and **practical driving trial** through the **Department of Motor Traffic (DMT)**.\n\n- **Verification note:** Confirm vehicle classes, age minimums, and Werahera/district appointment procedures with DMT.",
            si: "### රියදුරු බලපත්‍රය – නියැදි මාර්ගෝපදේශය\n\nනව රියදුරු බලපත්‍රයක් සඳහා සාමාන්‍යයෙන් **NTMI වෛද්‍ය සහතිකය**, **ලිඛිත පරීක්ෂණය**, **පුහුණු බලපත්‍රය** සහ **ප්‍රායෝගික පරීක්ෂණය** අවශ්‍ය වේ.",
            ta: "### சாரதி அனுமதிப்பத்திரம் – மாதிரி வழிகாட்டல்\n\nபுதிய சாரதி அனுமதிப்பத்திரத்திற்கு பொதுவாக **NTMI மருத்துவச் சான்றிதழ்**, **எழுத்துத் தேர்வு**, **பயிற்சி அனுமதிப்பத்திரம்** மற்றும் **செய்முறைத் தேர்வு** தேவைப்படும்."
        },
        documents: [
            {
                id: "dl-nic",
                name: "Valid National Identity Card (NIC)",
                description: "Original NIC required at medical, exam, and trial stages.",
                required: true
            },
            {
                id: "dl-birth",
                name: "Original Birth Certificate",
                description: "Used for age and identity verification at DMT registration.",
                required: true
            },
            {
                id: "dl-medical",
                name: "NTMI Medical Fitness Certificate",
                description: "Issued by the National Transport Medical Institute for the requested vehicle class.",
                required: true
            }
        ],
        journey: {
            id: "journey-driving",
            title: "Driving Licence Journey (Sample)",
            steps: [
                {
                    title: "Obtain NTMI Medical Certificate",
                    description: "Book and complete your medical vision/fitness check at an NTMI branch."
                },
                {
                    title: "Register & Sit Written Theory Exam",
                    description: "Submit documents at DMT and complete the road-rules theory exam."
                },
                {
                    title: "Practice with Learner Permit",
                    description: "Carry your learner permit while completing supervised driving practice."
                },
                {
                    title: "Pass Practical Trial",
                    description: "Attend the scheduled driving trial and receive temporary licence clearance."
                }
            ]
        },
        notices: [
            {
                variant: "info",
                title: "Vehicle Class Requirements",
                text: "Heavy vehicle classes carry higher minimum age and prior licence holding rules—verify directly with DMT."
            }
        ]
    },
    {
        id: "police",
        keywords: ["police", "clearance", "background", "පොලිස්", "பொலிஸ்"],
        category: { en: "Security & Clearance", si: "ආරක්ෂක සහ නිෂ්කාශන", ta: "பாதுகாப்பு & நற்சான்று" },
        title: {
            en: "Police Clearance Certificate Guidance",
            si: "පොලිස් නිෂ්කාශන වාර්තා මාර්ගෝපදේශය",
            ta: "பொலிஸ் நற்சான்றிதழ் வழிகாட்டி"
        },
        serviceType: { en: "Clearance Application", si: "නිෂ්කාශන අයදුම්පත", ta: "நற்சான்றிதழ் விண்ணப்பம்" },
        estimateNote: {
            en: "Processing depends on local police station verification and purpose (employment, visa, etc.).",
            si: "ප්‍රාදේශීය පොලිස් ස්ථාන පරීක්ෂාව සහ අරමුණ මත කාලය වෙනස් වේ.",
            ta: "உள்ளூர் பொலிஸ் நிலைய சரிபார்ப்பு மற்றும் நோக்கத்தைப் பொறுத்து கால அளவு மாறுபடும்."
        },
        office: {
            name: "Sri Lanka Police Clearance Unit (Sample Reference)",
            channel: "Official Sri Lanka Police Clearance Portal / Local Police Station",
            note: "Local station verification and residential details are typically reviewed."
        },
        url: "https://www.police.lk",
        summary: {
            en: "### Police Clearance Certificate – Sample Guidance\n\nA **Police Clearance Certificate** confirms whether an applicant has adverse criminal records for employment, migration, or visa purposes.\n\n- **Verification note:** Confirm current online application steps, fingerprint rules (for overseas applicants), and fees directly with Sri Lanka Police.",
            si: "### පොලිස් නිෂ්කාශන වාර්තාව – නියැදි මාර්ගෝපදේශය\n\nරැකියා, වීසා හෝ විදේශගත වීම් සඳහා පොලිස් නිෂ්කාශන වාර්තා නිකුත් කෙරේ.\n\n- **සටහන:** නිල අයදුම් කිරීමේ පියවර සහ ගාස්තු ශ්‍රී ලංකා පොලිස් නිල මූලාශ්‍රවලින් තහවුරු කර ගන්න.",
            ta: "### பொலிஸ் நற்சான்றிதழ் – மாதிரி வழிகாட்டல்\n\nவேலைவாய்ப்பு, விசா அல்லது குடியேற்றத் தேவைகளுக்காக பொலிஸ் நற்சான்றிதழ் வழங்கப்படுகிறது.\n\n- **குறிப்பு:** அதிகாரப்பூர்வ விண்ணப்பப் படிகள் மற்றும் கட்டணங்களை இலங்கை பொலிஸ் தளத்தில் உறுதிப்படுத்தவும்."
        },
        documents: [
            {
                id: "pc-nic",
                name: "National Identity Card (NIC)",
                description: "Clear copy of valid NIC matching application details.",
                required: true
            },
            {
                id: "pc-passport",
                name: "Passport Copy (if applying for overseas/visa)",
                description: "Often requested when clearance is addressed to an embassy or foreign employer.",
                required: false
            },
            {
                id: "pc-address",
                name: "Grama Niladhari / Address Details",
                description: "Accurate residential history for local police station verification.",
                required: true
            }
        ],
        journey: {
            id: "journey-police",
            title: "Police Clearance Journey (Sample)",
            steps: [
                {
                    title: "Confirm Purpose & Recipient Details",
                    description: "Verify the exact embassy, employer, or institution name required on the certificate."
                },
                {
                    title: "Prepare ID & Address History",
                    description: "Collect NIC/passport copies and accurate Sri Lankan residential addresses."
                },
                {
                    title: "Submit Clearance Application",
                    description: "Apply via the designated official Sri Lanka Police clearance channel."
                },
                {
                    title: "Station Verification & Issuance",
                    description: "Respond to any local station verification call and receive the certificate."
                }
            ]
        },
        notices: [
            {
                variant: "warning",
                title: "Accuracy of Address History",
                text: "Incomplete residential addresses can slow down local police station verification."
            }
        ]
    }
];

export function getServiceCatalog(language = "en") {
    return CATALOG.map((item) => ({
        id: item.id,
        category: item.category[language] || item.category.en,
        title: item.title[language] || item.title.en,
        serviceType: item.serviceType[language] || item.serviceType.en,
        estimateNote: item.estimateNote[language] || item.estimateNote.en,
        documentsPreview: item.documents.slice(0, 3).map((d) => d.name),
        url: item.url
    }));
}

function findBestService(query) {
    const q = String(query || "").toLowerCase();
    for (const item of CATALOG) {
        if (item.keywords.some((kw) => q.includes(kw.toLowerCase()))) {
            return item;
        }
    }
    return null;
}

function buildFallbackResponse(query, language, attachments) {
    const attachmentNote =
        attachments?.length > 0
            ? {
                  en: `\n\n> **Attachment Note (Demo):** You attached **${attachments.length}** file(s) locally for preview. In this frontend demonstration, files are not uploaded, scanned via OCR, or verified.`,
                  si: `\n\n> **ගොනු සටහන (ආදර්ශනය):** ඔබ ගොනු **${attachments.length}** ක් දේශීය පෙරදසුන සඳහා අමුණා ඇත. මෙම ඉදිරිපස ආදර්ශනයේදී ගොනු උඩුගත කිරීම හෝ OCR පරීක්ෂාව සිදු නොවේ.`,
                  ta: `\n\n> **இணைப்புக் குறிப்பு (மாதிரி):** நீங்கள் **${attachments.length}** கோப்பு(களை) உள்ளூரில் இணைத்துள்ளீர்கள். இந்த முகப்பு மாதிரியில் கோப்புகள் பதிவேற்றப்படவோ OCR மூலம் சரிபார்க்கப்படவோ மாட்டாது.`
              }[language] || ""
            : "";

    const baseText = {
        en: `### Hari Maga AI – Demonstration Overview\n\nI can provide structured sample guidance for Sri Lankan public services such as:\n- **National Identity Card (NIC)**\n- **Sri Lankan Passport**\n- **Birth Certificate**\n- **Taxpayer Identification Number (TIN)**\n- **Driving Licence**\n- **Police Clearance Certificate**\n\nAsk about any of these services (e.g., *"What documents are required for a passport?"*) to explore interactive journeys and document checklists.${attachmentNote}`,
        si: `### හරි මග AI – ආදර්ශන මගපෙන්වීම\n\nමට පහත ශ්‍රී ලංකා රාජ්‍ය සේවා සඳහා නියැදි මගපෙන්වීම් ලබා දිය හැක:\n- **ජාතික හැඳුනුම්පත (NIC)**\n- **විදේශ ගමන් බලපත්‍රය**\n- **උප්පැන්න සහතිකය**\n- **TIN බදු අංකය**\n- **රියදුරු බලපත්‍රය**\n- **පොලිස් නිෂ්කාශන වාර්තාව**\n\nඉහත සේවාවක් ගැන විමසා අන්තර්ක්‍රියාකාරී පියවර සහ ලියකියවිලි ලැයිස්තු බලන්න.${attachmentNote}`,
        ta: `### ஹரி மக AI – மாதிரி வழிகாட்டல்\n\nபின்வரும் இலங்கை பொதுச் சேவைகளுக்கான மாதிரி வழிகாட்டலை என்னால் வழங்க முடியும்:\n- **தேசிய அடையாள அட்டை (NIC)**\n- **கடவுச்சீட்டு (Passport)**\n- **பிறப்புச் சான்றிதழ்**\n- **TIN வரி எண்**\n- **சாரதி அனுமதிப்பத்திரம்**\n- **பொலிஸ் நற்சான்றிதழ்**\n\nஉதாரணமாக *"கடவுச்சீட்டுக்கு தேவையான ஆவணங்கள் யாவை?"* எனக் கேட்டுப் பாருங்கள்.${attachmentNote}`
    };

    return {
        text: baseText[language] || baseText.en,
        services: getServiceCatalog(language).slice(0, 3),
        documents: [],
        journey: null,
        notices: [
            {
                variant: "info",
                title:
                    language === "si"
                        ? "ස්වාධීන ආදර්ශන මාදිලිය"
                        : language === "ta"
                          ? "சுயாதீன மாதிரி முறை"
                          : "Independent Frontend Demo",
                text:
                    language === "si"
                        ? "නිල ගාස්තු, පෝරම සහ කාලසීමා සෑම විටම අදාළ රාජ්‍ය ආයතන මගින් තහවුරු කර ගන්න."
                        : language === "ta"
                          ? "அதிகாரப்பூர்வ கட்டணங்கள் மற்றும் நடைமுறைகளைத் தொடர்புடைய அரசு அலுவலகங்களில் உறுதிப்படுத்தவும்."
                          : "Hari Maga AI is an independent guide. Always verify official fees and rules directly with relevant offices."
            }
        ],
        nextActions: [
            { label: "National Identity Card", prompt: "How can I apply for a National Identity Card?" },
            { label: "Passport Requirements", prompt: "What documents are required for a passport?" },
            { label: "TIN Registration", prompt: "How can I register for a TIN?" }
        ],
        office: null,
        sources: []
    };
}

export function generateMockResponse({ query, language = "en", attachments = [] }) {
    const match = findBestService(query);
    if (!match) {
        return buildFallbackResponse(query, language, attachments);
    }

    const attachmentNote =
        attachments?.length > 0
            ? `\n\n> **Local Preview Note:** ${attachments.length} file(s) attached in your browser session. No server upload or automated verification was performed.`
            : "";

    const related = getServiceCatalog(language)
        .filter((s) => s.id !== match.id)
        .slice(0, 2);

    const primaryService = {
        id: match.id,
        category: match.category[language] || match.category.en,
        title: match.title[language] || match.title.en,
        serviceType: match.serviceType[language] || match.serviceType.en,
        estimateNote: match.estimateNote[language] || match.estimateNote.en,
        documentsPreview: match.documents.slice(0, 3).map((d) => d.name),
        url: match.url
    };

    const nextActions = [
        {
            label:
                language === "si"
                    ? "ලියකියවිලි පිරික්සන්න"
                    : language === "ta"
                      ? "ஆவணங்களைச் சரிபார்"
                      : "Review required documents",
            action: "focus-documents"
        },
        {
            label:
                language === "si"
                    ? "ගමන් මග සුරකින්න"
                    : language === "ta"
                      ? "பயணத்தைச் சேமி"
                      : "Save this journey",
            action: "save-journey"
        },
        {
            label:
                language === "si"
                    ? "අදාළ සේවා බලන්න"
                    : language === "ta"
                      ? "தொடர்புடைய சேவைகள்"
                      : "Explore related services",
            prompt:
                related[0]?.id === "passport"
                    ? "What documents are required for a passport?"
                    : "How can I obtain a birth certificate?"
        }
    ];

    return {
        text: `${match.summary[language] || match.summary.en}${attachmentNote}`,
        services: [primaryService, ...related],
        documents: match.documents,
        journey: match.journey,
        notices: match.notices,
        nextActions,
        office: match.office,
        sources: [{ label: match.office.name, url: match.url }]
    };
}
