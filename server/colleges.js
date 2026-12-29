// The colleges people can choose when they join. Anyone else types the name of theirs.
// A name is written "Full name (SHORT), City": the page makes the tag from it, such as VIT Chennai. Keep a name as it is once people have joined with it.
export const MIT = "mit-manipal"; // only its students are asked for year and branch
export const YEARS = ["1st year", "2nd year", "3rd year", "4th year", "Postgraduate"]; // as on the Naqaab website

/** "Manipal Institute of Technology (MIT), Manipal" -> "MIT Manipal". web/vote.js has the same rule. */
export const shortName = (name) => name.replace(/^.*\(([^()]+)\)(?:, (.+))?$/, (_, s, city) => (city ? `${s} ${city}` : s));
const lines = (text) => text.trim().split("\n").map((l) => l.trim());

// The ones in the Naqaab Database, the one with most members first, then the other colleges of MAHE.
const MAHE = lines(`
  Manipal Institute of Technology (MIT), Manipal
  Manipal School of Architecture and Planning (MSAP), Manipal
  Manipal School of Commerce and Economics (MSCE), Manipal
  Manipal Institute of Communication (MIC), Manipal
  Manipal Institute of Social Sciences, Humanities and Arts (MISHA), Manipal
  Manipal College of Health Professions (MCHP), Manipal
  Melaka Manipal Medical College (MMMC), Manipal
  Kasturba Medical College (KMC), Manipal
  Kasturba Medical College (KMC), Mangalore
  Manipal College of Dental Sciences (MCODS), Manipal
  Manipal College of Dental Sciences (MCODS), Mangalore
  Manipal College of Pharmaceutical Sciences (MCOPS), Manipal
  Manipal College of Nursing (MCON), Manipal
  Welcomgroup Graduate School of Hotel Administration (WGSHA), Manipal
  T. A. Pai Management Institute (TAPMI), Manipal
  Manipal Institute of Technology (MIT), Bengaluru
  Srishti Manipal Institute of Art, Design and Technology (Srishti), Bengaluru`);

// Well-known colleges in the rest of India, private ones first.
const INDIA = lines(`
  Vellore Institute of Technology (VIT), Vellore
  Vellore Institute of Technology (VIT), Chennai
  Vellore Institute of Technology (VIT), Bhopal
  Vellore Institute of Technology (VIT), Amaravati
  SRM Institute of Science and Technology Chennai (SRM), Kattankulathur
  SRM Institute of Science and Technology Chennai (SRM), Ramapuram
  SRM Institute of Science and Technology Chennai (SRM), Vadapalani
  SRM Institute of Science and Technology (SRM), Delhi NCR
  SRM Institute of Science and Technology (SRM), Tiruchirappalli
  SRM University (SRM), Amaravati
  SRM University (SRM), Sonipat
  Birla Institute of Technology and Science (BITS), Pilani
  Birla Institute of Technology and Science (BITS), Hyderabad
  Birla Institute of Technology and Science (BITS), Goa
  Amrita Vishwa Vidyapeetham (Amrita), Coimbatore
  Amrita Vishwa Vidyapeetham (Amrita), Bengaluru
  Amrita Vishwa Vidyapeetham (Amrita), Amritapuri
  Amrita Vishwa Vidyapeetham (Amrita), Chennai
  Amrita Vishwa Vidyapeetham (Amrita), Kochi
  Manipal University Jaipur (MUJ), Jaipur
  Sikkim Manipal Institute of Technology (SMIT), Sikkim
  Thapar Institute of Engineering and Technology (Thapar), Patiala
  Kalinga Institute of Industrial Technology (KIIT), Bhubaneswar
  Siksha 'O' Anusandhan (SOA), Bhubaneswar
  Lovely Professional University (LPU), Phagwara
  Chandigarh University (CU), Chandigarh
  Chitkara University (Chitkara), Punjab
  Amity University (Amity), Noida
  Amity University (Amity), Mumbai
  Amity University (Amity), Gurugram
  Amity University (Amity), Jaipur
  Amity University (Amity), Kolkata
  Amity University (Amity), Bengaluru
  Shiv Nadar University (SNU), Delhi NCR
  Shiv Nadar University (SNU), Chennai
  Ashoka University (Ashoka), Sonipat
  O.P. Jindal Global University (JGU), Sonipat
  Bennett University (Bennett), Greater Noida
  Sharda University (Sharda), Greater Noida
  Galgotias University (Galgotias), Greater Noida
  Jaypee Institute of Information Technology (JIIT), Noida
  BML Munjal University (BMU), Gurugram
  University of Petroleum and Energy Studies (UPES), Dehradun
  Graphic Era University (Graphic Era), Dehradun
  DIT University (DIT), Dehradun
  GLA University (GLA), Mathura
  Christ University (Christ University), Bengaluru
  PES University (PES), Bengaluru
  R.V. College of Engineering (RVCE), Bengaluru
  B.M.S. College of Engineering (BMSCE), Bengaluru
  M.S. Ramaiah Institute of Technology (MSRIT), Bengaluru
  Ramaiah University of Applied Sciences (RUAS), Bengaluru
  Dayananda Sagar University (DSU), Bengaluru
  Dayananda Sagar College of Engineering (DSCE), Bengaluru
  Bangalore Institute of Technology (BIT), Bengaluru
  Sir M. Visvesvaraya Institute of Technology (Sir MVIT), Bengaluru
  Nitte Meenakshi Institute of Technology (NMIT), Bengaluru
  New Horizon College of Engineering (NHCE), Bengaluru
  CMR Institute of Technology (CMRIT), Bengaluru
  REVA University (REVA), Bengaluru
  Presidency University (Presidency), Bengaluru
  Jain University (Jain University), Bengaluru
  Alliance University (Alliance), Bengaluru
  GITAM University (GITAM), Bengaluru
  GITAM University (GITAM), Hyderabad
  GITAM University (GITAM), Visakhapatnam
  Azim Premji University (APU), Bengaluru
  St. Joseph's University (SJU), Bengaluru
  Mount Carmel College (MCC), Bengaluru
  Kristu Jayanti University (KJU), Bengaluru
  National Law School of India University (NLSIU), Bengaluru
  Indian Institute of Science (IISc), Bengaluru
  International Institute of Information Technology (IIIT), Bengaluru
  International Institute of Information Technology (IIIT), Hyderabad
  KLE Technological University (KLE Tech), Hubballi
  JSS Science and Technology University (JSS STU), Mysuru
  NMAM Institute of Technology (NMAMIT), Nitte
  K.S. Hegde Medical Academy (KSHEMA), Mangaluru
  St. Aloysius University (St. Aloysius), Mangaluru
  Sahyadri College of Engineering and Management (Sahyadri), Mangaluru
  St. Joseph Engineering College (SJEC), Mangaluru
  Yenepoya University (Yenepoya), Mangaluru
  Shri Madhwa Vadiraja Institute of Technology and Management (SMVITM), Udupi
  Anna University, College of Engineering Guindy (CEG), Chennai
  Madras Institute of Technology (Anna University MIT), Chennai
  SSN College of Engineering (SSN), Chennai
  Sathyabama Institute of Science and Technology (Sathyabama), Chennai
  Hindustan Institute of Technology and Science (HITS), Chennai
  B.S. Abdur Rahman Crescent Institute (Crescent), Chennai
  Saveetha Institute of Medical and Technical Sciences (SIMATS), Chennai
  Saveetha Engineering College (Saveetha), Chennai
  Rajalakshmi Engineering College (REC), Chennai
  Sri Venkateswara College of Engineering (SVCE), Chennai
  Sri Sairam Engineering College (Sairam), Chennai
  St. Joseph's College of Engineering (SJCE), Chennai
  Vel Tech University (Vel Tech), Chennai
  Loyola College (Loyola), Chennai
  Madras Christian College (MCC), Chennai
  Stella Maris College (Stella Maris), Chennai
  Ethiraj College for Women (Ethiraj), Chennai
  M.O.P. Vaishnav College for Women (MOP), Chennai
  Sri Ramachandra Institute (SRIHER), Chennai
  L.V. Prasad Film and TV Academy (LV Prasad), Chennai
  PSG College of Technology (PSG Tech), Coimbatore
  PSG College of Arts and Science (PSG CAS), Coimbatore
  Coimbatore Institute of Technology (CIT), Coimbatore
  Kumaraguru College of Technology (KCT), Coimbatore
  Karunya Institute of Technology and Sciences (Karunya), Coimbatore
  Thiagarajar College of Engineering (TCE), Madurai
  Kongu Engineering College (KEC), Erode
  SASTRA University (SASTRA), Thanjavur
  Christian Medical College (CMC), Vellore
  Koneru Lakshmaiah University (KLU), Vijayawada
  Vignan's University (Vignan), Guntur
  Chaitanya Bharathi Institute of Technology (CBIT), Hyderabad
  VNR Vignana Jyothi Institute of Engineering and Technology (VNR VJIET), Hyderabad
  Vasavi College of Engineering (Vasavi), Hyderabad
  Gokaraju Rangaraju Institute of Engineering and Technology (GRIET), Hyderabad
  Mahindra University (Mahindra), Hyderabad
  Woxsen University (Woxsen), Hyderabad
  Anurag University (Anurag), Hyderabad
  ICFAI Foundation for Higher Education (ICFAI), Hyderabad
  Osmania University (Osmania), Hyderabad
  Jawaharlal Nehru Technological University (JNTU), Hyderabad
  University of Hyderabad (UoH), Hyderabad
  Annapurna College of Film and Media (Annapurna), Hyderabad
  Rajagiri School of Engineering and Technology (Rajagiri), Kochi
  Cochin University of Science and Technology (CUSAT), Kochi
  College of Engineering Trivandrum (CET), Thiruvananthapuram
  Sacred Heart College (SH), Kochi
  MIT World Peace University (MIT-WPU), Pune
  MIT Art, Design and Technology University (MIT-ADT), Pune
  MIT Academy of Engineering (MITAOE), Pune
  Symbiosis Institute of Technology (SIT), Pune
  Symbiosis Institute of Media and Communication (SIMC), Pune
  Symbiosis Centre for Media and Communication (SCMC), Pune
  Symbiosis Law School (SLS), Pune
  Symbiosis International University (Symbiosis), Pune
  College of Engineering Pune (COEP), Pune
  Pune Institute of Computer Technology (PICT), Pune
  Vishwakarma Institute of Technology (VIT), Pune
  Bharati Vidyapeeth (BVP), Pune
  D.Y. Patil College of Engineering (DYPCOE), Pune
  Cummins College of Engineering for Women (Cummins), Pune
  Fergusson College (Fergusson), Pune
  FLAME University (FLAME), Pune
  Film and Television Institute of India (FTII), Pune
  Narsee Monjee Institute of Management Studies (NMIMS), Mumbai
  Narsee Monjee Institute of Management Studies (NMIMS), Bengaluru
  Narsee Monjee Institute of Management Studies (NMIMS), Hyderabad
  Dwarkadas J. Sanghvi College of Engineering (DJSCE), Mumbai
  K.J. Somaiya School of Engineering (KJ Somaiya), Mumbai
  Veermata Jijabai Technological Institute (VJTI), Mumbai
  Sardar Patel Institute of Technology (SPIT), Mumbai
  Thadomal Shahani Engineering College (TSEC), Mumbai
  Vivekanand Education Society's Institute of Technology (VESIT), Mumbai
  Institute of Chemical Technology (ICT), Mumbai
  St. Xavier's College (Xavier's), Mumbai
  Jai Hind College (Jai Hind), Mumbai
  Mithibai College (Mithibai), Mumbai
  H.R. College of Commerce and Economics (HR College), Mumbai
  Kishinchand Chellaram College (KC College), Mumbai
  R.D. National College (National College), Mumbai
  Sophia College for Women (Sophia), Mumbai
  Whistling Woods International (Whistling Woods), Mumbai
  Tata Institute of Social Sciences (TISS), Mumbai
  Nirma University (Nirma), Ahmedabad
  Ahmedabad University (AU), Ahmedabad
  Pandit Deendayal Energy University (PDEU), Gandhinagar
  Dhirubhai Ambani University (DAU), Gandhinagar
  National Institute of Design (NID), Ahmedabad
  Parul University (Parul), Vadodara
  Maharaja Sayajirao University (MSU), Vadodara
  Indian Institute of Technology (IIT), Bombay
  Indian Institute of Technology (IIT), Delhi
  Indian Institute of Technology (IIT), Madras
  Indian Institute of Technology (IIT), Kanpur
  Indian Institute of Technology (IIT), Kharagpur
  Indian Institute of Technology (IIT), Roorkee
  Indian Institute of Technology (IIT), Guwahati
  Indian Institute of Technology (IIT), Hyderabad
  Indian Institute of Technology (IIT), BHU Varanasi
  Indian Institute of Technology (IIT), Indore
  Indian Institute of Technology (IIT), Gandhinagar
  Indian Institute of Technology (IIT), Ropar
  Indian Institute of Technology (IIT), Bhubaneswar
  Indian Institute of Technology (IIT), Patna
  Indian Institute of Technology (IIT), Mandi
  Indian Institute of Technology (IIT), Jodhpur
  Indian Institute of Technology (IIT), Tirupati
  Indian Institute of Technology (IIT), Palakkad
  Indian Institute of Technology (IIT), Dharwad
  Indian Institute of Technology (IIT), Goa
  Indian Institute of Technology (IIT), Bhilai
  Indian Institute of Technology (IIT), Jammu
  Indian Institute of Technology (IIT), ISM Dhanbad
  National Institute of Technology Karnataka (NITK), Surathkal
  National Institute of Technology (NIT), Tiruchirappalli
  National Institute of Technology (NIT), Warangal
  National Institute of Technology (NIT), Calicut
  National Institute of Technology (NIT), Rourkela
  National Institute of Technology (NIT), Goa
  National Institute of Technology (NIT), Kurukshetra
  National Institute of Technology (NIT), Durgapur
  National Institute of Technology (NIT), Silchar
  National Institute of Technology (NIT), Jamshedpur
  National Institute of Technology (NIT), Raipur
  National Institute of Technology (NIT), Patna
  Malaviya National Institute of Technology (MNIT), Jaipur
  Motilal Nehru National Institute of Technology (MNNIT), Prayagraj
  Maulana Azad National Institute of Technology (MANIT), Bhopal
  Visvesvaraya National Institute of Technology (VNIT), Nagpur
  Sardar Vallabhbhai National Institute of Technology (SVNIT), Surat
  Indian Institute of Information Technology (IIIT), Allahabad
  Indian Institute of Information Technology (IIIT), Gwalior
  Indraprastha Institute of Information Technology (IIIT), Delhi
  Delhi Technological University (DTU), Delhi
  Netaji Subhas University of Technology (NSUT), Delhi
  Guru Gobind Singh Indraprastha University (IPU), Delhi
  Jamia Millia Islamia (Jamia), Delhi
  Jawaharlal Nehru University (JNU), Delhi
  University of Delhi (DU), Delhi
  St. Stephen's College (St. Stephen's), Delhi
  Hindu College (Hindu College), Delhi
  Hansraj College (Hansraj), Delhi
  Miranda House (Miranda House), Delhi
  Lady Shri Ram College for Women (LSR), Delhi
  Shri Ram College of Commerce (SRCC), Delhi
  Kirori Mal College (KMC), Delhi
  Ramjas College (Ramjas), Delhi
  All India Institute of Medical Sciences (AIIMS), Delhi
  National School of Drama (NSD), Delhi
  National Institute of Fashion Technology (NIFT), Delhi
  National Institute of Fashion Technology (NIFT), Mumbai
  National Institute of Fashion Technology (NIFT), Bengaluru
  National Institute of Fashion Technology (NIFT), Chennai
  National Institute of Fashion Technology (NIFT), Hyderabad
  Punjab Engineering College (PEC), Chandigarh
  Panjab University (PU), Chandigarh
  Banaras Hindu University (BHU), Varanasi
  Aligarh Muslim University (AMU), Aligarh
  Harcourt Butler Technical University (HBTU), Kanpur
  Birla Institute of Technology (BIT), Mesra
  LNM Institute of Information Technology (LNMIIT), Jaipur
  Jaipur Engineering College and Research Centre (JECRC), Jaipur
  Jaypee University of Information Technology (JUIT), Solan
  Jadavpur University (JU), Kolkata
  University of Calcutta (CU), Kolkata
  Presidency University (Presidency), Kolkata
  St. Xavier's College (Xavier's), Kolkata
  Heritage Institute of Technology (Heritage), Kolkata
  Institute of Engineering and Management (IEM), Kolkata
  Techno India University (Techno India), Kolkata
  Satyajit Ray Film and Television Institute (SRFTI), Kolkata
  Indian Institute of Engineering Science and Technology (IIEST), Shibpur
  XLRI Xavier School of Management (XLRI), Jamshedpur
  C.V. Raman Global University (CGU), Bhubaneswar
  Medi-Caps University (Medi-Caps), Indore`);

const id = (name) => shortName(name).toLowerCase().replace(/['.]/g, "").replace(/[^a-z0-9]+/g, "-");
export const COLLEGES = [...MAHE.map((name) => ({ id: id(name), name, mahe: true })), ...INDIA.map((name) => ({ id: id(name), name }))];

// Someone who types "vit chennai" or the full name means the one on the list.
const key = (s) => s.toLowerCase().replace(/['’.]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const known = new Map(COLLEGES.flatMap((c) => [[key(shortName(c.name)), c], [key(c.name), c]]));
export const findCollege = (typed) => known.get(key(typed));
