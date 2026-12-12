from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('users', '0013_alter_notification_type_alter_routerating_stars'),
    ]

    operations = [
        migrations.AddField(
            model_name='route',
            name='geometry',
            field=models.JSONField(blank=True, null=True),
        ),
    ]
