import bcryptjs from 'bcryptjs';
import mongoose from 'mongoose';
import User from '../models/user.model.js';
import Subject from '../models/subject.model.js';
import Profile from '../models/profile.model.js';
import Topic from '../models/topic.model.js';
import Note from '../models/note.model.js';
import QuestionLog from '../models/questionLog.model.js';
import WrongQuestion from '../models/wrongQuestion.model.js';
import Exam from '../models/exam.model.js';
import StudyCycle from '../models/studyCycle.model.js';
import CycleHistory from '../models/cycleHistory.model.js';
import cloudinary from '../utils/cloudinary.js';
import { deleteNotesWithAttachments } from "../utils/noteAttachments.js";
import Deck from '../models/deck.model.js';
import Flashcard from '../models/flashcard.model.js';
import Essay from '../models/essay.model.js';
import Repertoire from '../models/repertoire.model.js';
import EssaySkeleton from '../models/essaySkeleton.model.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_NAME_LENGTH = 60;
const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 72; // limite do bcrypt

export const updateUser = async (req, res) => {
    const { name, quickLinks } = req.body;

    try {
        const user = await User.findById(req.userId);
        if (!user) {
            return res.status(404).json({ success: false, message: "User not found" });
        }

        if (name !== undefined) {
            const cleanName = String(name).trim().replace(/\s+/g, " ");
            if (!cleanName) {
                return res.status(400).json({ success: false, message: "O nome é obrigatório." });
            }
            if (cleanName.length > MAX_NAME_LENGTH) {
                return res.status(400).json({ success: false, message: `O nome pode ter no máximo ${MAX_NAME_LENGTH} caracteres.` });
            }
            user.name = cleanName;
        }
        if (quickLinks) user.quickLinks = quickLinks;

        await user.save();

        // Nunca devolve o hash da senha nem tokens internos.
        const { password, resetPasswordtoken, resetPasswordexpiresAt, verificationToken, verificationExpiresAt, ...safeUser } = user.toObject();

        res.status(200).json({ success: true, message: "User updated successfully", user: safeUser });

    } catch (error) {
        console.log("error in updateUser ", error);
        res.status(500).json({ success: false, message: "Server error" });
    }
}

// Opções aceitas para cada preferência de aparência.
const APPEARANCE_OPTIONS = {
    layout: ["top", "sidebar"],
    collapsed: [true, false],
    side: ["left", "right"],
    density: ["comfortable", "compact"],
    width: ["narrow", "default", "wide"],
};

// Só as chaves conhecidas e com valor válido.
const cleanAppearance = (input) =>
    Object.fromEntries(
        Object.entries(APPEARANCE_OPTIONS)
            .filter(([key, options]) => options.includes(input?.[key]))
            .map(([key]) => [key, input[key]])
    );

export const getAppearance = async (req, res) => {
    try {
        const user = await User.findById(req.userId).select("appearance").lean();
        if (!user) {
            return res.status(404).json({ success: false, message: "User not found" });
        }
        res.status(200).json({ success: true, appearance: cleanAppearance(user.appearance) });
    } catch (error) {
        console.log("error in getAppearance ", error);
        res.status(500).json({ success: false, message: "Server error" });
    }
}

export const updateAppearance = async (req, res) => {
    try {
        const patch = cleanAppearance(req.body);
        if (Object.keys(patch).length === 0) {
            return res.status(400).json({ success: false, message: "Nenhuma preferência válida enviada." });
        }

        // Grava só as chaves enviadas, sem apagar as demais.
        const changes = Object.fromEntries(Object.entries(patch).map(([key, value]) => [`appearance.${key}`, value]));
        const result = await User.updateOne({ _id: req.userId }, { $set: changes });
        if (result.matchedCount === 0) {
            return res.status(404).json({ success: false, message: "User not found" });
        }
        res.status(200).json({ success: true, appearance: patch });
    } catch (error) {
        console.log("error in updateAppearance ", error);
        res.status(500).json({ success: false, message: "Server error" });
    }
}

// Dados da conta para a página de perfil: nome, datas e um resumo de tudo que o usuário já estudou
// (somando todos os perfis de estudo).
export const getAccount = async (req, res) => {
    try {
        const user = await User.findById(req.userId).select("name createdAt lastLogin");
        if (!user) {
            return res.status(404).json({ success: false, message: "User not found" });
        }

        const userId = new mongoose.Types.ObjectId(req.userId);

        const [profilesCount, subjects] = await Promise.all([
            Profile.countDocuments({ user_id: userId }),
            Subject.find({ user_id: userId }).select("_id active").lean(),
        ]);

        const subjectIds = subjects.map((subject) => subject._id);

        const [topicsCount, concludedTopicsCount, notesCount, questionRows] = await Promise.all([
            Topic.countDocuments({ subject_id: { $in: subjectIds } }),
            Topic.countDocuments({ subject_id: { $in: subjectIds }, status: "CONCLUIDO" }),
            Note.countDocuments({ user_id: userId }),
            QuestionLog.aggregate([
                { $match: { user_id: userId } },
                { $group: { _id: null, total: { $sum: "$total" }, correct: { $sum: "$correct" } } },
            ]),
        ]);

        const questionsTotal = questionRows[0]?.total ?? 0;
        const questionsCorrect = questionRows[0]?.correct ?? 0;

        res.status(200).json({
            success: true,
            account: {
                name: user.name,
                createdAt: user.createdAt,
                lastLogin: user.lastLogin,
                stats: {
                    profiles: profilesCount,
                    subjects: subjects.length,
                    activeSubjects: subjects.filter((subject) => subject.active !== false).length,
                    topics: topicsCount,
                    concludedTopics: concludedTopicsCount,
                    notes: notesCount,
                    questionsTotal,
                    questionsCorrect,
                },
            },
        });
    } catch (error) {
        console.log("error in getAccount ", error);
        res.status(500).json({ success: false, message: "Server error" });
    }
}

export const changePassword = async (req, res) => {
    const { currentPassword, newPassword } = req.body ?? {};

    try {
        if (typeof currentPassword !== "string" || typeof newPassword !== "string" || !currentPassword || !newPassword) {
            return res.status(400).json({ success: false, message: "Informe a senha atual e a nova senha." });
        }
        if (newPassword.length < MIN_PASSWORD_LENGTH) {
            return res.status(400).json({ success: false, message: `A nova senha deve ter pelo menos ${MIN_PASSWORD_LENGTH} caracteres.` });
        }
        if (newPassword.length > MAX_PASSWORD_LENGTH) {
            return res.status(400).json({ success: false, message: `A nova senha pode ter no máximo ${MAX_PASSWORD_LENGTH} caracteres.` });
        }

        const user = await User.findById(req.userId);
        if (!user) {
            return res.status(404).json({ success: false, message: "User not found" });
        }

        const isCurrentValid = await bcryptjs.compare(currentPassword, user.password);
        if (!isCurrentValid) {
            return res.status(400).json({ success: false, message: "A senha atual está incorreta." });
        }

        const isSamePassword = await bcryptjs.compare(newPassword, user.password);
        if (isSamePassword) {
            return res.status(400).json({ success: false, message: "A nova senha deve ser diferente da atual." });
        }

        user.password = await bcryptjs.hash(newPassword, 10);
        await user.save();

        res.status(200).json({ success: true, message: "Senha alterada com sucesso!" });
    } catch (error) {
        console.log("error in changePassword ", error);
        res.status(500).json({ success: false, message: "Server error" });
    }
}

export const addStudyTime = async (req, res) => {
    const { minutes } = req.body;

    try {
        const user = await User.findById(req.userId);
        if (!user) {
            return res.status(404).json({ success: false, message: "User not found" });
        }

        user.totalStudyTime = (user.totalStudyTime || 0) + minutes;
        await user.save();

        res.status(200).json({ success: true, totalStudyTime: user.totalStudyTime });
    } catch (error) {
        console.log("error in addStudyTime ", error);
        res.status(500).json({ success: false, message: "Server error" });
    }
}

export const getStudyTime = async (req, res) => {
    try {
        const user = await User.findById(req.userId);
        if (!user) {
            return res.status(404).json({ success: false, message: "User not found" });
        }
        res.status(200).json({ success: true, totalStudyTime: user.totalStudyTime || 0 });
    } catch (error) {
        console.log("error in getStudyTime ", error);
        res.status(500).json({ success: false, message: "Server error" });
    }
}

// FUNÇOES ADMIN
export const getAllUsersAdmin = async (req, res) => {
    try {
        const requester = await User.findById(req.userId).select("isAdmin");
        if (!requester || !requester.isAdmin) {
            return res.status(403).json({ success: false, message: "Acesso negado. Apenas administradores." });
        }

        // Só os campos que a tela de Admin usa: nunca devolve o hash da senha nem tokens internos.
        // Os totais saem de agregações (uma consulta por coleção) em vez de uma busca por usuário.
        const [users, subjects, topicRows, profiles, noteRows, questionRows, flashcardRows, deckRows, essayRows, wrongRows] = await Promise.all([
            User.find().select("name email isAdmin isVerified createdAt lastLogin totalStudyTime").sort({ createdAt: -1 }).lean(),
            Subject.find().select("title color active user_id").lean(),
            Topic.aggregate([
                {
                    $group: {
                        _id: "$subject_id",
                        topics: { $sum: 1 },
                        concluded: { $sum: { $cond: [{ $eq: ["$status", "CONCLUIDO"] }, 1, 0] } },
                        attachments: { $sum: { $size: { $ifNull: ["$attachments", []] } } },
                    },
                },
            ]),
            Profile.find().select("name examDate user_id").sort({ createdAt: 1 }).lean(),
            Note.aggregate([{ $group: { _id: "$user_id", count: { $sum: 1 } } }]),
            QuestionLog.aggregate([
                {
                    $group: {
                        _id: "$user_id",
                        total: { $sum: "$total" },
                        correct: { $sum: "$correct" },
                        lastAt: { $max: "$answeredAt" },
                    },
                },
            ]),
            Flashcard.aggregate([{ $group: { _id: "$user_id", count: { $sum: 1 } } }]),
            Deck.aggregate([{ $group: { _id: "$user_id", count: { $sum: 1 } } }]),
            Essay.aggregate([{ $match: { draft: { $ne: true } } }, { $group: { _id: "$user_id", count: { $sum: 1 }, lastAt: { $max: "$writtenAt" } } }]),
            WrongQuestion.aggregate([
                {
                    $group: {
                        _id: "$user_id",
                        total: { $sum: 1 },
                        pending: { $sum: { $cond: ["$resolved", 0, 1] } },
                    },
                },
            ]),
        ]);

        const topicsBySubject = new Map(topicRows.map((row) => [String(row._id), row]));
        const profilesByUser = new Map();
        for (const profile of profiles) {
            const key = String(profile.user_id);
            if (!profilesByUser.has(key)) profilesByUser.set(key, []);
            profilesByUser.get(key).push({ _id: profile._id, name: profile.name, examDate: profile.examDate ?? null });
        }
        const byUser = (rows) => new Map(rows.map((row) => [String(row._id), row]));
        const questionsByUser = byUser(questionRows);
        const flashcardsByUser = byUser(flashcardRows);
        const decksByUser = byUser(deckRows);
        const essaysByUser = byUser(essayRows);
        const wrongByUser = byUser(wrongRows);
        const notesByUser = new Map(noteRows.map((row) => [String(row._id), row.count]));

        const subjectsByUser = new Map();
        for (const subject of subjects) {
            const key = String(subject.user_id);
            if (!subjectsByUser.has(key)) subjectsByUser.set(key, []);
            subjectsByUser.get(key).push(subject);
        }

        const usersWithStats = users.map((user) => {
            let topicsCount = 0;
            let concludedTopicsCount = 0;
            let attachmentsCount = 0;

            const userSubjects = (subjectsByUser.get(String(user._id)) ?? []).map((subject) => {
                const stats = topicsBySubject.get(String(subject._id));
                topicsCount += stats?.topics ?? 0;
                concludedTopicsCount += stats?.concluded ?? 0;
                attachmentsCount += stats?.attachments ?? 0;

                return {
                    _id: subject._id,
                    title: subject.title,
                    color: subject.color,
                    active: subject.active !== false,
                    topicsCount: stats?.topics ?? 0,
                };
            });

            return {
                ...user,
                profilesCount: (profilesByUser.get(String(user._id)) ?? []).length,
                profiles: profilesByUser.get(String(user._id)) ?? [],
                questionsTotal: questionsByUser.get(String(user._id))?.total ?? 0,
                questionsCorrect: questionsByUser.get(String(user._id))?.correct ?? 0,
                lastQuestionAt: questionsByUser.get(String(user._id))?.lastAt ?? null,
                flashcardsCount: flashcardsByUser.get(String(user._id))?.count ?? 0,
                decksCount: decksByUser.get(String(user._id))?.count ?? 0,
                essaysCount: essaysByUser.get(String(user._id))?.count ?? 0,
                lastEssayAt: essaysByUser.get(String(user._id))?.lastAt ?? null,
                wrongQuestionsTotal: wrongByUser.get(String(user._id))?.total ?? 0,
                wrongQuestionsPending: wrongByUser.get(String(user._id))?.pending ?? 0,
                subjectsCount: userSubjects.length,
                topicsCount,
                concludedTopicsCount,
                attachmentsCount,
                notesCount: notesByUser.get(String(user._id)) ?? 0,
                subjects: userSubjects,
            };
        });

        res.status(200).json({ success: true, users: usersWithStats });
    } catch (error) {
        console.log("error in getAllUsersAdmin ", error);
        res.status(500).json({ success: false, message: "Server error" });
    }
}

// Perfis do usuário com matérias e assuntos (carregado só quando o admin abre os detalhes).
export const getUserDetailsAdmin = async (req, res) => {
    const { id } = req.params;

    try {
        const requester = await User.findById(req.userId).select("isAdmin");
        if (!requester || !requester.isAdmin) {
            return res.status(403).json({ success: false, message: "Acesso negado. Apenas administradores." });
        }
        if (!mongoose.isValidObjectId(id)) {
            return res.status(404).json({ success: false, message: "Usuário não encontrado." });
        }

        const [profiles, subjects] = await Promise.all([
            Profile.find({ user_id: id }).select("name examDate").sort({ createdAt: 1 }).lean(),
            Subject.find({ user_id: id }).select("title color active profile_id order createdAt").lean(),
        ]);
        const topics = await Topic.find({ subject_id: { $in: subjects.map((subject) => subject._id) } })
            .select("title status subject_id parent_id order")
            .sort({ order: 1, _id: 1 })
            .lean();

        const topicsBySubject = new Map();
        for (const topic of topics) {
            const key = String(topic.subject_id);
            if (!topicsBySubject.has(key)) topicsBySubject.set(key, []);
            topicsBySubject.get(key).push({
                _id: topic._id,
                title: topic.title,
                status: topic.status,
                parentId: topic.parent_id ?? null,
            });
        }

        // Matérias manualmente ordenadas primeiro; as demais por data de criação.
        const sortedSubjects = [...subjects].sort((a, b) => {
            const oa = a.order ?? Infinity;
            const ob = b.order ?? Infinity;
            return oa !== ob ? oa - ob : new Date(a.createdAt) - new Date(b.createdAt);
        });

        const groups = profiles.map((profile) => ({ _id: profile._id, name: profile.name, examDate: profile.examDate ?? null, subjects: [] }));
        const byProfile = new Map(groups.map((group) => [String(group._id), group]));
        let orphans = null;
        for (const subject of sortedSubjects) {
            const entry = {
                _id: subject._id,
                title: subject.title,
                color: subject.color,
                active: subject.active !== false,
                topics: topicsBySubject.get(String(subject._id)) ?? [],
            };
            const group = subject.profile_id ? byProfile.get(String(subject.profile_id)) : null;
            if (group) {
                group.subjects.push(entry);
            } else {
                // Matéria antiga, ainda sem perfil.
                orphans ??= { _id: "sem-perfil", name: "Sem perfil", examDate: null, subjects: [] };
                orphans.subjects.push(entry);
            }
        }
        if (orphans) groups.push(orphans);

        res.status(200).json({ success: true, profiles: groups });
    } catch (error) {
        console.log("error in getUserDetailsAdmin ", error);
        res.status(500).json({ success: false, message: "Server error" });
    }
}

export const updateUserAdmin = async (req, res) => {
    const { id } = req.params;
    const { name, email, isAdmin, isVerified } = req.body ?? {};

    try {
        const requester = await User.findById(req.userId).select("isAdmin");
        if (!requester || !requester.isAdmin) {
            return res.status(403).json({ success: false, message: "Acesso negado. Apenas administradores." });
        }

        const userToUpdate = mongoose.isValidObjectId(id) ? await User.findById(id) : null;
        if (!userToUpdate) {
            return res.status(404).json({ success: false, message: "Usuário não encontrado." });
        }

        // Evita que o único administrador se tranque para fora da própria página.
        if (String(userToUpdate._id) === String(req.userId) && isAdmin === false) {
            return res.status(400).json({ success: false, message: "Você não pode remover o seu próprio acesso de administrador." });
        }

        if (name !== undefined) {
            const cleanName = String(name).trim().replace(/\s+/g, " ");
            if (!cleanName) {
                return res.status(400).json({ success: false, message: "O nome é obrigatório." });
            }
            if (cleanName.length > MAX_NAME_LENGTH) {
                return res.status(400).json({ success: false, message: `O nome pode ter no máximo ${MAX_NAME_LENGTH} caracteres.` });
            }
            userToUpdate.name = cleanName;
        }

        if (email !== undefined) {
            const cleanEmail = String(email).trim();
            if (!EMAIL_REGEX.test(cleanEmail)) {
                return res.status(400).json({ success: false, message: "Informe um e-mail válido." });
            }
            if (cleanEmail !== userToUpdate.email) {
                const emailInUse = await User.exists({ email: cleanEmail, _id: { $ne: userToUpdate._id } });
                if (emailInUse) {
                    return res.status(409).json({ success: false, message: "Este e-mail já está em uso por outra conta." });
                }
                userToUpdate.email = cleanEmail;
            }
        }

        if (typeof isAdmin === "boolean") userToUpdate.isAdmin = isAdmin;
        if (typeof isVerified === "boolean") userToUpdate.isVerified = isVerified;

        await userToUpdate.save();

        // Nunca devolve o hash da senha nem tokens internos.
        const { password, resetPasswordtoken, resetPasswordexpiresAt, verificationToken, verificationExpiresAt, quickLinks, __v, ...safeUser } = userToUpdate.toObject();

        res.status(200).json({ success: true, message: "Usuário atualizado com sucesso", user: safeUser });
    } catch (error) {
        if (error?.code === 11000) {
            return res.status(409).json({ success: false, message: "Este e-mail já está em uso por outra conta." });
        }
        console.log("error in updateUserAdmin ", error);
        res.status(500).json({ success: false, message: "Erro no servidor" });
    }
}

export const deleteUserAdmin = async (req, res) => {
    const { id } = req.params;

    try {
        const requester = await User.findById(req.userId).select("isAdmin");
        if (!requester || !requester.isAdmin) {
            return res.status(403).json({ success: false, message: "Acesso negado. Apenas administradores." });
        }

        const userToDelete = mongoose.isValidObjectId(id) ? await User.findById(id).select("_id") : null;
        if (!userToDelete) {
            return res.status(404).json({ success: false, message: "Usuário não encontrado." });
        }

        if (String(userToDelete._id) === String(req.userId)) {
            return res.status(400).json({ success: false, message: "Você não pode excluir a sua própria conta." });
        }

        const subjects = await Subject.find({ user_id: id });
        const subjectIds = subjects.map(m => m._id);

        const topics = await Topic.find({ subject_id: { $in: subjectIds } });

        for (const topic of topics) {
            if (topic.attachments && topic.attachments.length > 0) {
                const deletePromises = topic.attachments.map(file => cloudinary.uploader.destroy(file.public_id));
                await Promise.all(deletePromises);
            }
        }

        await Topic.deleteMany({ subject_id: { $in: subjectIds } });
        await Subject.deleteMany({ user_id: id });
        await Profile.deleteMany({ user_id: id });
        // Sem isto, notas, questões, ciclo e histórico do usuário ficariam órfãos no banco.
        // (O cronograma semanal é apagado pelo gatilho do model de usuário.)
        await Promise.all([
            deleteNotesWithAttachments({ user_id: id }),
            QuestionLog.deleteMany({ user_id: id }),
            WrongQuestion.deleteMany({ user_id: id }),
            Exam.deleteMany({ user_id: id }),
            StudyCycle.deleteMany({ user_id: id }),
            CycleHistory.deleteMany({ user_id: id }),
            Flashcard.deleteMany({ user_id: id }),
            Deck.deleteMany({ user_id: id }),
            Essay.deleteMany({ user_id: id }),
            Repertoire.deleteMany({ user_id: id }),
            EssaySkeleton.deleteMany({ user_id: id }),
        ]);
        await User.findByIdAndDelete(id);

        res.status(200).json({ success: true, message: "Usuário e todos os seus dados foram excluídos com sucesso." });

    } catch (error) {
        console.log("error in deleteUserAdmin ", error);
        res.status(500).json({ success: false, message: "Erro no servidor ao excluir usuário" });
    }
}
