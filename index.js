require('dotenv').config();
const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);
const { MongoClient, ServerApiVersion, ObjectId } = require('mongodb');
const express = require('express');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const app = express();
const port = process.env.PORT || 5000;

// Middleware
app.use(cors({
    origin: [
        'http://localhost:5173',
        'https://asset-verse-management-client.web.app',
        'https://asset-verse-management-client.firebaseapp.com'
    ],
    credentials: true
}));
app.use(express.json());

// Verify Token Middleware
const verifyToken = (req, res, next) => {
    const authHeader = req.headers.authorization;
    if (!authHeader) return res.status(401).send({ message: "Unauthorized" });

    const token = authHeader.split(" ")[1];
    jwt.verify(token, process.env.JWT_SECRET, (err, decoded) => {
        if (err) return res.status(403).send({ message: "Forbidden" });
        req.decoded = decoded;
        next();
    });
};

const uri = process.env.MONGO_URI;

const client = new MongoClient(uri, {
    serverApi: {
        version: ServerApiVersion.v1,
        strict: true,
        deprecationErrors: true,
    }
});

// Database Collections (Globally for Vercel efficiency)
const database = client.db('asset-verse');
const packagesCollection = database.collection('packages');
const usersCollection = database.collection('users');
const assetsCollection = database.collection('assets');
const requestsCollection = database.collection('requests');
const affiliationsCollection = database.collection('employeeAffiliations');

async function run() {
    try {
        // await client.connect(); // Vercel optimization: only connect when needed
        console.log("MongoDB connection attempt successful!");
    } catch (error) {
        console.error("MongoDB Connection Error:", error);
    }
}
run().catch(console.dir);

// --- API Routes ---

app.get('/', (req, res) => {
    res.send('AssetVerse Server is running properly!');
});

// 1. JWT & Users Role
app.post("/jwt", async (req, res) => {
    const user = req.body;
    const token = jwt.sign({ email: user.email }, process.env.JWT_SECRET, {
        expiresIn: "7d",
    });
    res.send({ token });
});

app.get("/users/role/:email", verifyToken, async (req, res) => {
    const email = req.params.email;
    const user = await usersCollection.findOne({ email });
    res.send({ role: user?.role });
});

// 2. User Registration & Profile
app.post("/users/hr", async (req, res) => {
    const hr = req.body;
    const exists = await usersCollection.findOne({ email: hr.email });
    if (exists) return res.send({ message: "HR already exists" });
    const result = await usersCollection.insertOne(hr);
    res.send(result);
});

app.post("/users/employee", async (req, res) => {
    const employee = req.body;
    const exists = await usersCollection.findOne({ email: employee.email });
    if (exists) return res.send({ message: "Employee already exists" });
    const result = await usersCollection.insertOne(employee);
    res.send(result);
});

app.get('/user-profile/:email', verifyToken, async (req, res) => {
    const email = req.params.email;
    const user = await usersCollection.findOne({ email });
    res.send(user);
});

app.patch('/update-profile/:email', verifyToken, async (req, res) => {
    const email = req.params.email;
    const { name, dob, photo } = req.body;
    const result = await usersCollection.updateOne(
        { email },
        { $set: { name, dob, photo } }
    );
    res.send(result);
});

app.patch('/update-hr-profile/:email', verifyToken, async (req, res) => {
    const email = req.params.email;
    const { name, companyName, companyLogo } = req.body;
    const result = await usersCollection.updateOne(
        { email },
        { $set: { name, companyName, companyLogo } }
    );
    res.send(result);
});

// 3. Package & Payment
app.get('/packages', async (req, res) => {
    const result = await packagesCollection.find().toArray();
    res.send(result);
});

app.post('/create-payment-intent', verifyToken, async (req, res) => {
    const { price } = req.body;
    const amount = parseInt(price * 100);
    const paymentIntent = await stripe.paymentIntents.create({
        amount, currency: 'usd', payment_method_types: ['card']
    });
    res.send({ clientSecret: paymentIntent.client_secret });
});

app.patch('/upgrade-package', verifyToken, async (req, res) => {
    const { email, newLimit } = req.body;
    const result = await usersCollection.updateOne({ email }, { $set: { packageLimit: newLimit } });
    res.send(result);
});

app.patch('/update-package-after-payment', verifyToken, async (req, res) => {
    const { email, newLimit } = req.body;
    const result = await usersCollection.updateOne({ email }, { $set: { packageLimit: newLimit } });
    res.send(result);
});

// 4. Asset Management (HR)
app.get('/assets/:email', verifyToken, async (req, res) => {
    const result = await assetsCollection.find({ hrEmail: req.params.email }).toArray();
    res.send(result);
});

app.post('/assets', verifyToken, async (req, res) => {
    const asset = req.body;
    asset.availableQuantity = asset.quantity;
    const result = await assetsCollection.insertOne(asset);
    res.send(result);
});

app.put('/assets/:id', verifyToken, async (req, res) => {
    const id = req.params.id;
    const updatedAsset = req.body;
    const result = await assetsCollection.updateOne(
        { _id: new ObjectId(id) },
        { $set: { productName: updatedAsset.productName, productType: updatedAsset.productType, quantity: updatedAsset.quantity } }
    );
    res.send(result);
});

app.delete('/assets/:id', verifyToken, async (req, res) => {
    const result = await assetsCollection.deleteOne({ _id: new ObjectId(req.params.id) });
    res.send(result);
});

// 5. Employee Requests & Management
app.get('/all-available-assets', verifyToken, async (req, res) => {
    const result = await assetsCollection.find({ quantity: { $gt: 0 } }).toArray();
    res.send(result);
});

app.post('/asset-requests', verifyToken, async (req, res) => {
    const request = req.body;
    const result = await requestsCollection.insertOne(request);
    res.send(result);
});

app.get('/my-assets/:email', verifyToken, async (req, res) => {
    const result = await requestsCollection.find({ requesterEmail: req.params.email }).toArray();
    res.send(result);
});

app.get('/hr-requests/:email', verifyToken, async (req, res) => {
    const result = await requestsCollection.find({ hrEmail: req.params.email }).toArray();
    res.send(result);
});

// 6. Approval, Rejection & Return
app.patch('/approve-request/:id', verifyToken, async (req, res) => {
    const requestId = req.params.id;
    const { assetId, employeeEmail, hrEmail, companyName } = req.body;

    const hr = await usersCollection.findOne({ email: hrEmail });
    const isAffiliated = await affiliationsCollection.findOne({ employeeEmail, hrEmail });

    if (!isAffiliated && hr.currentEmployees >= hr.packageLimit) {
        return res.send({ success: false, message: "Package limit reached! Please upgrade." });
    }

    await assetsCollection.updateOne({ _id: new ObjectId(assetId) }, { $inc: { quantity: -1 } });
    await requestsCollection.updateOne({ _id: new ObjectId(requestId) }, { $set: { status: 'approved', approvalDate: new Date().toISOString() } });

    if (!isAffiliated) {
        await affiliationsCollection.insertOne({
            employeeEmail, hrEmail, companyName, affiliationDate: new Date().toISOString(), status: 'active'
        });
        await usersCollection.updateOne({ email: hrEmail }, { $inc: { currentEmployees: 1 } });
    }
    res.send({ success: true });
});

app.patch('/reject-request/:id', verifyToken, async (req, res) => {
    const result = await requestsCollection.updateOne(
        { _id: new ObjectId(req.params.id) },
        { $set: { status: 'rejected' } }
    );
    res.send(result);
});

app.patch('/return-asset/:id', verifyToken, async (req, res) => {
    const requestId = req.params.id;
    const { assetId } = req.body;
    const requestUpdate = await requestsCollection.updateOne(
        { _id: new ObjectId(requestId) },
        { $set: { status: 'returned', returnDate: new Date().toISOString() } }
    );
    if (requestUpdate.modifiedCount > 0) {
        await assetsCollection.updateOne({ _id: new ObjectId(assetId) }, { $inc: { quantity: 1 } });
        res.send({ success: true });
    } else {
        res.status(400).send({ message: "Failed to return asset" });
    }
});

// 7. Team & Employee Management
app.get('/my-employees/:email', verifyToken, async (req, res) => {
    const email = req.params.email;
    const affiliations = await affiliationsCollection.find({ hrEmail: email }).toArray();
    const employeeEmails = affiliations.map(aff => aff.employeeEmail);
    const users = await usersCollection.find({ email: { $in: employeeEmails } }).toArray();

    const combinedData = affiliations.map(aff => {
        const userDetail = users.find(u => u.email === aff.employeeEmail);
        return { ...aff, photo: userDetail?.photo, name: userDetail?.name || 'Unknown' };
    });
    res.send(combinedData);
});

app.get('/my-team/:email', verifyToken, async (req, res) => {
    const email = req.params.email;
    const affiliation = await affiliationsCollection.findOne({ employeeEmail: email });
    if (!affiliation) return res.send({ noCompany: true });

    const teamAffiliations = await affiliationsCollection.find({ hrEmail: affiliation.hrEmail }).toArray();
    const teamEmails = teamAffiliations.map(a => a.employeeEmail);
    const teamMembers = await usersCollection.find({ email: { $in: teamEmails } }).toArray();
    res.send({ teamMembers, companyName: affiliation.companyName });
});

app.delete('/remove-employee/:id', verifyToken, async (req, res) => {
    const id = req.params.id;
    const { hrEmail } = req.query;
    const deleteResult = await affiliationsCollection.deleteOne({ _id: new ObjectId(id) });
    if (deleteResult.deletedCount > 0) {
        await usersCollection.updateOne({ email: hrEmail }, { $inc: { currentEmployees: -1 } });
        res.send({ success: true });
    } else {
        res.status(404).send({ message: "Employee not found" });
    }
});

// Server Listen
app.listen(port, () => {
    console.log(`AssetVerse Server running on port ${port}`);
});