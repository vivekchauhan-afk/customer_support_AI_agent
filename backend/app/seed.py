import os
import sys
import datetime

# Ensure backend root is on sys.path
backend_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if backend_dir not in sys.path:
    sys.path.insert(0, backend_dir)

from app.database import engine, Base, SessionLocal
from app.models import User, Order, Ticket, Message, Refund, Escalation, UserRole, OrderStatus, TicketStatus, TicketPriority, SenderType
import bcrypt

def get_password_hash(password: str) -> str:
    # Use bcrypt directly to avoid passlib deprecation or configuration issues
    salt = bcrypt.gensalt()
    return bcrypt.hashpw(password.encode("utf-8"), salt).decode("utf-8")

def seed_database():
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()

    # Check if already seeded
    if db.query(User).first():
        print("Database already contains data. Skipping seed.")
        db.close()
        return

    print("Seeding initial users...")
    # 1. Users
    customer1 = User(
        name="Alice Sharma",
        email="alice@example.com",
        password_hash=get_password_hash("password123"),
        role=UserRole.CUSTOMER.value,
        created_at=datetime.datetime.utcnow() - datetime.timedelta(days=60)
    )
    customer2 = User(
        name="Bob Verma",
        email="bob@example.com",
        password_hash=get_password_hash("password123"),
        role=UserRole.CUSTOMER.value,
        created_at=datetime.datetime.utcnow() - datetime.timedelta(days=45)
    )
    support_agent = User(
        name="Rajesh Support",
        email="support@example.com",
        password_hash=get_password_hash("agent123"),
        role=UserRole.SUPPORT_AGENT.value,
        created_at=datetime.datetime.utcnow() - datetime.timedelta(days=90)
    )

    db.add_all([customer1, customer2, support_agent])
    db.commit()
    db.refresh(customer1)
    db.refresh(customer2)
    db.refresh(support_agent)

    print("Seeding initial orders...")
    now = datetime.datetime.utcnow()

    # 2. Orders for Alice (customer1)
    # Case A: Eligible for automatic refund (Delivered 4 days ago, <= 5000)
    ord_1001 = Order(
        id="ORD-1001",
        customer_id=customer1.id,
        status=OrderStatus.DELIVERED.value,
        delivery_date=now - datetime.timedelta(days=4),
        total_amount=2499.0,
        category="Electronics",
        item_details=[
            {"name": "Wireless Noise-Canceling Earbuds", "qty": 1, "price": 2499.0, "category": "Electronics"}
        ],
        created_at=now - datetime.timedelta(days=7)
    )

    # Case B: High Value Refund (> 5000, Delivered 6 days ago -> Requires Human Escalation)
    ord_1002 = Order(
        id="ORD-1002",
        customer_id=customer1.id,
        status=OrderStatus.DELIVERED.value,
        delivery_date=now - datetime.timedelta(days=6),
        total_amount=18500.0,
        category="Electronics",
        item_details=[
            {"name": "Ultra HD 4K Smart Monitor 27-inch", "qty": 1, "price": 18500.0, "category": "Electronics"}
        ],
        created_at=now - datetime.timedelta(days=10)
    )

    # Case C: Expired Return Window (Delivered 25 days ago > 14 days window -> Policy Rejection)
    ord_1003 = Order(
        id="ORD-1003",
        customer_id=customer1.id,
        status=OrderStatus.DELIVERED.value,
        delivery_date=now - datetime.timedelta(days=25),
        total_amount=3200.0,
        category="Electronics",
        item_details=[
            {"name": "Mechanical Gaming Keyboard RGB", "qty": 1, "price": 3200.0, "category": "Electronics"}
        ],
        created_at=now - datetime.timedelta(days=30)
    )

    # Case D: Clothing item within 30-day window
    ord_1004 = Order(
        id="ORD-1004",
        customer_id=customer1.id,
        status=OrderStatus.DELIVERED.value,
        delivery_date=now - datetime.timedelta(days=12),
        total_amount=1599.0,
        category="Clothing",
        item_details=[
            {"name": "Premium Cotton Denim Jacket", "qty": 1, "price": 1599.0, "category": "Clothing"}
        ],
        created_at=now - datetime.timedelta(days=16)
    )

    # Order for Bob (customer2) - To test cross-customer data isolation
    ord_2001 = Order(
        id="ORD-2001",
        customer_id=customer2.id,
        status=OrderStatus.DELIVERED.value,
        delivery_date=now - datetime.timedelta(days=2),
        total_amount=899.0,
        category="Books",
        item_details=[
            {"name": "The DevOps Handbook 2nd Edition", "qty": 1, "price": 899.0, "category": "Books"}
        ],
        created_at=now - datetime.timedelta(days=5)
    )

    db.add_all([ord_1001, ord_1002, ord_1003, ord_1004, ord_2001])
    db.commit()

    print("Seeding sample ticket and messages...")
    sample_ticket = Ticket(
        id="TCK-101",
        customer_id=customer1.id,
        order_id="ORD-1004",
        subject="Size inquiry for Denim Jacket",
        description="The size feels slightly larger than expected. Can I exchange or return?",
        category="Clothing",
        status=TicketStatus.OPEN.value,
        priority=TicketPriority.MEDIUM.value,
        created_at=now - datetime.timedelta(hours=2)
    )
    db.add(sample_ticket)
    db.commit()
    db.refresh(sample_ticket)

    msg1 = Message(
        ticket_id=sample_ticket.id,
        sender_type=SenderType.CUSTOMER.value,
        content="Hi, I received my jacket for order ORD-1004, but it is slightly loose. What is the return procedure?",
        created_at=now - datetime.timedelta(hours=2)
    )
    msg2 = Message(
        ticket_id=sample_ticket.id,
        sender_type=SenderType.AI_AGENT.value,
        content="Hello Alice! For Clothing & Apparel, items are eligible for return or refund within 30 days of delivery, provided original tags are intact. Since ORD-1004 was delivered 12 days ago, it is fully eligible. Would you like me to process a refund?",
        created_at=now - datetime.timedelta(hours=1, minutes=58)
    )
    db.add_all([msg1, msg2])
    db.commit()

    db.close()
    print("Database seeding completed successfully!")

if __name__ == "__main__":
    seed_database()
