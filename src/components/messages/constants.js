export const message = {
  id: "MSG-00241",
  subject: "Important: Upcoming Training Schedule",
  category: "Announcement",
  status: "Delivered",
  sender: "Administrator",
  date: "December 12, 2026 · 9:00 AM",
  recipients: 248,
  content: `Dear Students,

We would like to inform you that the upcoming training sessions will commence on Monday, December 21, 2026.

Please ensure that you log in to your dashboard and review the training schedule. All students are expected to participate in their assigned sessions.

Thank you for your cooperation.

Management Team`,
};

export const initialComments = [
  {
    id: 1,
    sender: "John Mensah",
    role: "Student",
    initials: "JM",
    date: "Dec 13, 2026 · 10:32 AM",
    message:
      "Thank you for the information. Please, will the training materials be available for download after the session?",
    admin: false,
    replies: [
      {
        id: 2,
        sender: "Admin",
        role: "Administrator",
        initials: "AD",
        date: "Dec 13, 2026 · 11:05 AM",
        message:
          "Yes. All training materials will be made available in your student dashboard after the session.",
        admin: true,
        replies: [],
      },
    ],
  },
  {
    id: 3,
    sender: "Sarah Owusu",
    role: "Student",
    initials: "SO",
    date: "Dec 13, 2026 · 12:18 PM",
    message: "Will students who miss a session have access to a recording?",
    admin: false,
    replies: [],
  },
  {
    id: 4,
    sender: "Michael Asare",
    role: "Student",
    initials: "MA",
    date: "Dec 13, 2026 · 1:42 PM",
    message:
      "Please, will the training link be shared before the session begins?",
    admin: false,
    replies: [],
  },
];

export const COLORS = {
  green: "#079B59",
  greenDark: "#07884F",
  greenLight: "#DDF8EB",
  greenSoft: "#EDF9F3",
  dark: "#17243B",
  text: "#344258",
  muted: "#8490A3",
  border: "#E9EDF2",
  blueLight: "#EDF4FF",
};

export const cardStyle = {
  background: "#FFFFFF",
  border: `1px solid ${COLORS.border}`,
  borderRadius: 10,
  boxShadow: "0 3px 12px rgba(20, 35, 60, 0.035)",
};

export const sectionHeading = {
  color: COLORS.dark,
  fontSize: 16,
  fontWeight: 700,
};
